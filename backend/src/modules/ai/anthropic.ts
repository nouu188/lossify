import { createRequire } from 'node:module';

type Sdk = typeof import('@anthropic-ai/sdk');
let sdk: Sdk | null = null;

/** Loaded only on a server with a key, because it makes the start longer. */
export const loadSdk = (): Sdk =>
  (sdk ??= createRequire(__filename)('@anthropic-ai/sdk') as Sdk);

/** null: nobody has loaded it, so no error can come from it. */
export const loadedSdk = (): Sdk | null => sdk;
