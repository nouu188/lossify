import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { ProblemDto } from '../../src/contracts/api';
import { PROBLEM_WORDS } from '../../src/contracts/problem-words';

export const TEST_ORIGIN = 'http://localhost:5173';
export const TEST_CODE = 'test-code-123';

/** Signs in through dev login and returns the `lossify_sid=...` cookie pair. */
export async function loginAs(
  app: NestExpressApplication,
  email: string,
  origin = TEST_ORIGIN,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/dev-login')
    .set('Origin', origin)
    .send({ email, code: TEST_CODE });
  if (res.status !== 200)
    throw new Error(`dev-login failed for ${email}: ${res.status}`);
  const cookies = (res.headers['set-cookie'] ?? []) as unknown as string[];
  const pair = cookies.find((c) => c.startsWith('lossify_sid='));
  if (!pair) throw new Error('no session cookie');
  return pair.split(';')[0];
}

/** The page writes the sentence for it, in the language of the reader. Without one it can only say that it failed. */
function hasReasons(res: request.Response): void {
  if (res.status < 400) return;
  const { reason, detail, errors = [] } = res.body as ProblemDto;
  for (const why of [{ reason, detail }, ...errors])
    if (!why.reason || !Object.hasOwn(PROBLEM_WORDS, why.reason))
      throw new Error(`Refused without a reason: ${JSON.stringify(why)}`);
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Supertest wrappers that send Origin (and Cookie when given). Bodies are JSON. Every refusal must say why. */
export function http(app: NestExpressApplication, cookie?: string) {
  const make = (method: Method) => (path: string, body?: unknown) => {
    const base = request(app.getHttpServer())
      [method](path)
      .set('Origin', TEST_ORIGIN);
    // Next to the API there are the files of the page.
    if (/^\/api\b/i.test(path)) void base.expect(hasReasons);
    const withCookie = cookie ? base.set('Cookie', cookie) : base;
    return body === undefined ? withCookie : withCookie.send(body as object);
  };
  return {
    get: make('get'),
    post: make('post'),
    put: make('put'),
    patch: make('patch'),
    delete: make('delete'),
  };
}
