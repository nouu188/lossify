import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type {
  BetaMessageParam,
  BetaStopReason,
  BetaTool,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';

export interface FakeRequest {
  body: {
    model: string;
    messages: BetaMessageParam[];
    system: { text: string }[];
    tools: BetaTool[];
  } & Record<string, unknown>;
  /** The request exactly as it left the app. */
  raw: string;
  headers: Record<string, string | string[] | undefined>;
  /** The app hung up before the answer was complete. */
  aborted: boolean;
}

export interface FakeReply {
  /** One text block; a list is sent piece by piece. */
  text?: string | string[];
  /** `json` replaces the serialized input, to send something broken. */
  tools?: { name: string; input?: unknown; json?: string }[];
  /** Default: tool_use when there are tools, otherwise end_turn. */
  stop?: BetaStopReason;
  /** The asked model declines after a thought and a call; this one takes over. */
  handOverTo?: string;
  usage?: { input: number; output: number; cached?: number };
  /** Send the text, then never finish. */
  hang?: boolean;
  /** Fail in the middle of the stream, after the text. */
  streamError?: string;
  /** Answer with this HTTP error instead of a stream. */
  error?: { status: number; type: string; code?: string };
  /** Pause between pieces of text, for demos. */
  delayMs?: number;
}

const newId = (prefix: string) => `${prefix}_${randomBytes(9).toString('hex')}`;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A scripted stand-in for the Messages API that speaks its real streaming format. No model is involved. */
export async function startFakeAnthropic(
  answer: (request: FakeRequest) => FakeReply | Promise<FakeReply>,
  /** model: the name it signs its answers with, by default the one that was asked. */
  options: { port?: number; model?: string } = {},
) {
  const requests: FakeRequest[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return res.writeHead(404).end();
      const request: FakeRequest = {
        body: JSON.parse(raw) as FakeRequest['body'],
        raw,
        headers: req.headers,
        aborted: false,
      };
      requests.push(request);
      res.on('close', () => (request.aborted = !res.writableFinished));
      const model = options.model ?? request.body.model;
      void Promise.resolve(answer(request)).then((reply) =>
        send(res, request, reply, model),
      );
    });
  });
  await new Promise<void>((done) =>
    server.listen(options.port ?? 0, '127.0.0.1', done),
  );
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    close: () => {
      server.closeAllConnections();
      return new Promise((done) => server.close(done));
    },
  };
}

async function send(
  res: ServerResponse,
  request: FakeRequest,
  reply: FakeReply,
  model: string,
): Promise<void> {
  res.setHeader('request-id', newId('req'));
  if (reply.error) {
    const { status, type, code } = reply.error;
    res.writeHead(status, {
      'content-type': 'application/json',
      'x-should-retry': 'false',
    });
    res.end(
      JSON.stringify({
        type: 'error',
        error: {
          type,
          message: 'scripted error',
          ...(code ? { details: { error_code: code } } : {}),
        },
      }),
    );
    return;
  }

  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const event = (type: string, data: object = {}) =>
    res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  const usage = {
    input_tokens: reply.usage?.input ?? 100,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: reply.usage?.cached ?? 0,
  };
  const stop = reply.stop ?? (reply.tools?.length ? 'tool_use' : 'end_turn');
  const cutShort = stop === 'max_tokens';

  event('message_start', {
    message: {
      id: newId('msg'),
      type: 'message',
      role: 'assistant',
      model: reply.handOverTo ?? model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { ...usage, output_tokens: 1 },
    },
  });

  // Thinking comes first and must be sent back unchanged.
  let index = 0;
  event('content_block_start', {
    index,
    content_block: { type: 'thinking', thinking: '', signature: '' },
  });
  event('content_block_delta', {
    index,
    delta: {
      type: 'signature_delta',
      signature: `sig_${requestNumber(request)}`,
    },
  });
  event('content_block_stop', { index });
  index++;

  if (reply.handOverTo) {
    const declined = { id: newId('toolu'), name: 'get_show', input: {} };
    const handOver = {
      from: { model: request.body.model },
      to: { model: reply.handOverTo },
      trigger: { type: 'refusal', category: null },
    };
    for (const content_block of [
      { type: 'tool_use', ...declined },
      { type: 'fallback', ...handOver },
    ]) {
      event('content_block_start', { index, content_block });
      event('content_block_stop', { index });
      index++;
    }
  }
  if (reply.text !== undefined) {
    event('content_block_start', {
      index,
      content_block: { type: 'text', text: '' },
    });
    for (const text of [reply.text].flat()) {
      event('content_block_delta', {
        index,
        delta: { type: 'text_delta', text },
      });
      if (reply.delayMs) await sleep(reply.delayMs);
    }
    if (reply.hang) return;
    if (reply.streamError) {
      event('error', {
        error: { type: reply.streamError, message: 'scripted error' },
      });
      res.end();
      return;
    }
    event('content_block_stop', {
      index,
      ...(cutShort && !reply.tools ? { incomplete: true } : {}),
    });
    index++;
  }
  for (const tool of reply.tools ?? []) {
    event('content_block_start', {
      index,
      content_block: {
        type: 'tool_use',
        id: newId('toolu'),
        name: tool.name,
        input: {},
      },
    });
    const json = tool.json ?? JSON.stringify(tool.input ?? {});
    for (const partial_json of json.match(/[\s\S]{1,20}/g) ?? ['']) {
      event('content_block_delta', {
        index,
        delta: { type: 'input_json_delta', partial_json },
      });
    }
    event('content_block_stop', { index });
    index++;
  }
  event('message_delta', {
    delta: { stop_reason: stop, stop_sequence: null },
    usage: { ...usage, output_tokens: reply.usage?.output ?? 50 },
  });
  event('message_stop');
  res.end();
}

/** Different for every step of a chat, so a test can tell whose thinking came back. */
const requestNumber = (request: FakeRequest): number =>
  request.body.messages.length;

/** Text of the newest question, without what the app adds in front of it. */
export function lastQuestion(messages: BetaMessageParam[]): string {
  for (const { role, content } of messages.toReversed()) {
    if (role !== 'user' || !content) continue;
    if (typeof content === 'string') return content;
    const text = content.filter((b) => b.type === 'text').at(-1);
    if (text) return text.text;
  }
  return '';
}

/** Results of the tools that ran since the newest question, by tool name. */
export function toolResults(
  messages: BetaMessageParam[],
): { name: string; isError: boolean; result: unknown }[] {
  const names = new Map<string, string>();
  let results: { name: string; isError: boolean; result: unknown }[] = [];
  for (const { role, content } of messages) {
    if (!content || typeof content === 'string') continue;
    if (role === 'user' && content.some((b) => b.type === 'text')) results = [];
    for (const block of content) {
      if (block.type === 'tool_use') names.set(block.id, block.name);
      if (block.type !== 'tool_result') continue;
      results.push({
        name: names.get(block.tool_use_id) ?? '',
        isError: block.is_error ?? false,
        result: readResult(block.content as string),
      });
    }
  }
  return results;
}

function readResult(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    return content;
  }
}
