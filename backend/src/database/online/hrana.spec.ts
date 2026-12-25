import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Hrana, NoAnswer, Refused } from './hrana';

/** What comes back in the place of an answer. Whoever saves has to know: did the database say no, or does nobody know? */
describe('An answer to a request', () => {
  let said = { status: 200, body: '' };
  const server = createServer((req, res) => {
    req.resume();
    req.on('end', () =>
      res.writeHead(said.status, { connection: 'close' }).end(said.body),
    );
  });
  let remote: Hrana;
  beforeAll(async () => {
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as AddressInfo;
    remote = new Hrana(`http://127.0.0.1:${port}`, null);
  });
  afterAll(() => {
    remote.close();
    server.close();
  });

  const error = { message: 'no', code: 'ODD' };
  const ok = (response: object) => ({ type: 'ok', response });
  const close = ok({ type: 'close' });
  it.each<[string, number, unknown]>([
    ['a page of something in front of it', 502, '<h1>Bad gateway</h1>'],
    ['a time that is over', 408, { message: 'timeout' }],
    ['the same with a code', 408, { message: 'timeout', code: 'TIMEOUT' }],
    ['a refusal without a code', 400, { message: 'no' }],
    ['a page that is not there', 404, 'not here'],
    ['a line that was closed', 499, ''],
    ['nothing', 200, ''],
    ['nothing in particular', 200, 'null'],
    ['no results', 200, { results: [] }],
    ['a result without anything in it', 200, { results: [{ type: 'ok' }] }],
    ['no steps', 200, { results: [ok({ type: 'batch', result: {} }), close] }],
  ])('is "nobody knows" when it is %s', async (_what, status, body) => {
    said = {
      status,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    };
    const answer = await remote
      .write([{ sql: 'SELECT 1' }])
      .catch((thrown: unknown) => thrown);
    expect(answer).toBeInstanceOf(NoAnswer);
    expect(answer).toMatchObject({ wasSent: true });
  });

  it.each<[string, number, unknown, string]>([
    ['the database says so', 400, error, 'ODD'],
    ['it says so for one request', 200, { results: [{ error }] }, 'ODD'],
    ['the token is wrong', 401, 'Unauthorized', '401'],
    ['it has too much to do', 429, { message: 'later' }, '429'],
  ])('is a "no" when %s', async (_what, status, body, code) => {
    said = {
      status,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    };
    const answer = await remote
      .write([{ sql: 'SELECT 1' }])
      .catch((thrown: unknown) => thrown);
    expect(answer).toBeInstanceOf(Refused);
    expect(answer).toMatchObject({ code });
  });
});
