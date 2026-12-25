import type Anthropic from '@anthropic-ai/sdk';
import type {
  BetaContentBlock,
  BetaMessage,
  BetaMessageParam,
  BetaToolResultBlockParam,
  BetaToolUseBlock,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { AI_LIMITS } from '../../contracts/ai';
import type { AiOutcome } from '../../contracts/ai';
import { outcomeOfError } from './ai-client';
import { PROMPT } from './ai-prompt';
import { loadSdk } from './anthropic';

/** Room for thinking plus a short answer. */
const MAX_TOKENS = 4000;
/** Lookups in one answer, over all its steps. Real questions need one to five. */
const MAX_CALLS = 12;
/** Around 100,000 tokens. A chat that is this long is never sent again, not even in the middle of an answer. */
const MAX_TRANSCRIPT_CHARS = 300_000;
/** Lower than in most texts, so that an estimate is rather too high. */
const CHARS_PER_TOKEN = 2;

export interface LoopInput {
  client: Anthropic;
  model: string;
  /** Opaque: lets the provider act on abuse without knowing who it is. */
  userHash: string;
  /** Ends with the person's message. The loop only appends, so that a cached or signed prefix stays valid. */
  transcript: BetaMessageParam[];
  /** Aborts with a TimeoutError when time is up, with anything else when it was stopped. */
  signal: AbortSignal;
  onText: (delta: string) => void;
  /** Never throws: a failed tool is an answer too. */
  runTool: (
    call: BetaToolUseBlock,
  ) => Promise<{ content: string; isError: boolean }>;
}

export interface LoopResult {
  outcome: AiOutcome;
  /** false = the provider will not take this transcript again; the next message needs a new chat. */
  resumable: boolean;
  /** Thrown by the provider or the SDK, for the log. */
  error?: unknown;
  /** The model that answered last; not always the one that was asked. */
  model: string;
  requestIds: string[];
  /** Read at the full price. Reads from the cache cost a twentieth and are counted apart. */
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
}

/**
 * One answer: ask the model, run the tools it calls, ask again, until it is done or a limit is reached.
 * Whatever happens, every tool call left in the transcript has its result, so the chat can go on.
 */
export async function runLoop(input: LoopInput): Promise<LoopResult> {
  const { APIError, APIUserAbortError, BadRequestError } = loadSdk();
  const { transcript, signal } = input;
  const result: LoopResult = {
    outcome: 'failed',
    resumable: true,
    model: input.model,
    requestIds: [],
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
  };
  const end = (outcome: AiOutcome, more: Partial<LoopResult> = {}) => ({
    ...result,
    outcome,
    ...more,
  });
  let spoke = false;
  let ran = 0;
  /** The provider needs a result for every call, also for one that is not run. */
  const resultOf = async (call: BetaToolUseBlock, step: number) => {
    const notRun = (why: string) => ({
      content: `Not run: ${why}.`,
      isError: true,
    });
    if (step === AI_LIMITS.steps) return notRun('too many steps');
    if (signal.aborted) return notRun('the answer was stopped');
    if (++ran > MAX_CALLS) return notRun('too many lookups');
    return input.runTool(call);
  };

  for (let step = 1; ; step++) {
    if (JSON.stringify(transcript).length > MAX_TRANSCRIPT_CHARS)
      return end('step-limit');
    let said = '';
    const stream = input.client.beta.messages.stream(
      {
        ...PROMPT,
        model: input.model,
        max_tokens: MAX_TOKENS,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        // Also caches the growing chat, next to the marker on the system prompt.
        cache_control: { type: 'ephemeral' },
        metadata: { user_id: input.userHash },
        messages: transcript,
      },
      { signal },
    );
    stream.on('text', (delta) => {
      if (spoke && said === '') input.onText('\n\n');
      said += delta;
      spoke = true;
      input.onText(delta);
    });

    let message: BetaMessage;
    try {
      message = await stream.finalMessage();
    } catch (error) {
      const rejected = error instanceof APIError ? error.requestID : null;
      const before = result.outputTokens;
      count(result, stream.request_id ?? rejected, stream.currentMessage);
      // How much was written is only reported at the end of an answer, which never came.
      result.outputTokens = Math.max(
        result.outputTokens,
        before + Math.ceil(said.length / CHARS_PER_TOKEN),
      );
      keepText(transcript, said);
      if (signal.aborted || error instanceof APIUserAbortError) {
        const timeUp = (signal.reason as Error | undefined)?.name;
        return end(timeUp === 'TimeoutError' ? 'step-limit' : 'stopped');
      }
      // Tool input that is not JSON is no APIError. Asking again helps, as long as nothing was shown yet.
      const retry = !(error instanceof APIError) && said === '';
      if (retry && step < AI_LIMITS.steps) continue;
      return end(outcomeOfError(error), {
        error,
        resumable: !(error instanceof BadRequestError),
      });
    }
    count(result, stream.request_id, message);

    const content = replayable(message.content);
    const calls = content.filter((block) => block.type === 'tool_use');
    switch (message.stop_reason) {
      case 'tool_use': {
        if (calls.length === 0) return end('failed');
        transcript.push({ role: 'assistant', content });
        const results: BetaToolResultBlockParam[] = [];
        for (const call of calls) {
          const { content, isError } = await resultOf(call, step);
          results.push({
            type: 'tool_result',
            tool_use_id: call.id,
            content,
            is_error: isError,
          });
        }
        transcript.push({ role: 'user', content: results });
        if (step === AI_LIMITS.steps) return end('step-limit');
        break;
      }
      case 'pause_turn':
        if (calls.length > 0) return end('failed');
        transcript.push({ role: 'assistant', content });
        if (step === AI_LIMITS.steps) return end('step-limit');
        break;
      case 'end_turn':
      case 'stop_sequence': {
        // After a hand-over between models a finished answer can still hold a call that never ran.
        const answer = content.filter((block) => block.type !== 'tool_use');
        if (answer.some((block) => block.type === 'text'))
          transcript.push({ role: 'assistant', content: answer });
        return end('complete');
      }
      case 'max_tokens':
        keepText(transcript, said);
        return end('too-long');
      case 'model_context_window_exceeded':
        keepText(transcript, said);
        return end('too-long', { resumable: false });
      case 'refusal':
        return end('refused');
      default:
        // schema_enforcement_failed and anything newer: discard the turn, run nothing.
        return end('failed');
    }
  }
}

/** An answer that was cut off is kept as plain text: half a tool call or thought cannot be sent back. */
function keepText(transcript: BetaMessageParam[], said: string): void {
  if (said.trim() !== '')
    transcript.push({
      role: 'assistant',
      content: [{ type: 'text', text: said }],
    });
}

/**
 * When another model took over in the middle, the thoughts and calls of the first one must not be sent back,
 * and the provider never takes an empty text. Everything else is replayed exactly as it came.
 */
function replayable(content: BetaContentBlock[]): BetaContentBlock[] {
  const handOver = content.findLastIndex((block) => block.type === 'fallback');
  return content.filter((block, i) =>
    block.type === 'text'
      ? block.text.trim() !== ''
      : i >= handOver || block.type === 'fallback',
  );
}

function count(
  result: LoopResult,
  requestId: string | null | undefined,
  message: BetaMessage | undefined,
): void {
  if (requestId) result.requestIds.push(requestId);
  if (!message) return;
  result.model = message.model;
  // Each entry is one attempt; the totals next to it leave out a model that declined.
  const { iterations } = message.usage;
  for (const usage of iterations?.length ? iterations : [message.usage]) {
    result.inputTokens +=
      usage.input_tokens + (usage.cache_creation_input_tokens ?? 0);
    result.cachedTokens += usage.cache_read_input_tokens ?? 0;
    result.outputTokens += usage.output_tokens;
  }
}
