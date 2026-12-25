import type Anthropic from '@anthropic-ai/sdk';
import type { Provider } from '@nestjs/common';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import type { AiOutcome } from '../../contracts/ai';
import { loadSdk, loadedSdk } from './anthropic';

/** Anthropic client, or null when the server has no key. */
export const AI_CLIENT = Symbol('AI_CLIENT');
export type AiClient = Anthropic | null;

/**
 * Every setting is explicit: left out, the SDK reads ANTHROPIC_* variables and local logins of the machine,
 * and could send club data with somebody else's account. Its logger is off because it prints prompts.
 */
export const aiClientProvider: Provider<AiClient> = {
  provide: AI_CLIENT,
  inject: [ENV],
  useFactory: (env: Env) => {
    if (env.ANTHROPIC_API_KEY === null) return null;
    const { Anthropic } = loadSdk();
    return new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY,
      authToken: null,
      baseURL: env.AI_BASE_URL ?? 'https://api.anthropic.com',
      timeout: 60_000,
      maxRetries: 1,
      logLevel: 'off',
    });
  },
};

/** The kinds of failure that ask something different of the person. The rest is "failed". */
export function outcomeOfError(error: unknown): AiOutcome {
  // An error in the middle of a stream has no HTTP status or class of its own, only a type.
  const sdk = loadedSdk();
  if (!sdk || !(error instanceof sdk.APIError)) return 'failed';
  if (
    error.errorCode === 'enforced_spend_limit_reached' ||
    error instanceof sdk.PaymentRequiredError ||
    error.type === 'billing_error'
  )
    return 'spend-limit';
  if (
    error instanceof sdk.RateLimitError ||
    error instanceof sdk.OverloadedError ||
    error instanceof sdk.APIConnectionTimeoutError ||
    error.type === 'rate_limit_error' ||
    error.type === 'overloaded_error'
  )
    return 'busy';
  return 'failed';
}

/** For the log. Never the message: it can quote the request, the answer or a database row. */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown error';
  const sdk = loadedSdk();
  if (sdk && error instanceof sdk.APIError) {
    return [error.name, error.status, error.type, error.requestID]
      .filter(Boolean)
      .join(' ');
  }
  const frames = error.stack?.match(/^\s+at .+$/gm)?.slice(0, 5) ?? [];
  return [error.name, ...frames].join('\n');
}
