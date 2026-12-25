import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';

/** The fetch used for outside services. Tests replace it, so they never reach the internet. */
export const FETCH = Symbol('FETCH');
export type Fetch = typeof fetch;

const OUTBOUND_TIMEOUT_MS = 3_000;
export const OUTBOUND_MAX_BYTES = 1_000_000;
const TEXT_MAX = 300;
/** Too late, ended by the caller, or the line went: also in the middle of an answer that began well. */
const BROKE_OFF = new Set(['TimeoutError', 'AbortError', 'TypeError']);

/** Text of another site, cut before anything reads it: some of our patterns are slow on very long text. */
export const outsideText = z.string().transform((s) => s.slice(0, TEXT_MAX));

/** An outside service gave no usable answer. The message is safe to log. */
export class OutboundError extends Error {
  constructor(
    message: string,
    /** The HTTP status, when there was a whole answer. */
    readonly status?: number,
  ) {
    super(message);
    this.name = 'OutboundError';
  }
}

export interface Ask {
  headers?: Record<string, string>;
  /** Ends the call early, for a caller who has a limit for several calls together. */
  signal?: AbortSignal;
  /** For a call that nobody waits for. */
  timeoutMs?: number;
}

/** Reads small public JSON documents. Callers build the URL themselves and never pass on one a person typed. */
@Injectable()
export class OutboundClient {
  constructor(@Inject(FETCH) private readonly fetch: Fetch) {}

  async getJson<T>(
    url: URL,
    schema: z.ZodType<T>,
    { headers, signal, timeoutMs = OUTBOUND_TIMEOUT_MS }: Ask = {},
  ): Promise<T> {
    let status: number | undefined;
    try {
      const time = AbortSignal.timeout(timeoutMs);
      const res = await this.fetch(url, {
        // The services we use answer directly; following a redirect could lead to any host.
        redirect: 'error',
        signal: signal ? AbortSignal.any([signal, time]) : time,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; SongLookup/1.0)',
          ...headers,
        },
      });
      ({ status } = res);
      // Checked before the body: YouTube explains errors in plain text.
      if (!res.ok) {
        await res.body?.cancel();
        throw new OutboundError(`${url.hostname} answered ${status}`, status);
      }
      return schema.parse(JSON.parse(await readText(res)));
    } catch (err) {
      if (err instanceof OutboundError) throw err;
      // The name only: messages can repeat what a person typed.
      const { name } = err as Error;
      throw new OutboundError(
        `${url.hostname} failed: ${name}`,
        BROKE_OFF.has(name) ? undefined : status,
      );
    }
  }
}

async function readText(res: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body ?? []) {
    size += chunk.byteLength;
    if (size > OUTBOUND_MAX_BYTES) throw new RangeError('Answer too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}
