import { createServer, get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { bytesSent, countSent } from './bytes-sent';

describe('bytesSent', () => {
  it('counts what goes out, also on a connection that is still open, and nothing twice', async () => {
    const server = createServer((req, res) => {
      if (req.url === '/open') res.write('x'.repeat(5_000));
      else res.end('x'.repeat(100_000));
    });
    server.on('connection', countSent);
    server.on('connection', countSent);
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as AddressInfo;
    const before = bytesSent();
    const ask = (path: string) =>
      new Promise<() => void>((done) => {
        const req = get({ port, host: '127.0.0.1', path, agent: false });
        req.on('response', (res) => {
          if (path === '/open')
            res.once('data', () => done(() => void req.destroy()));
          else res.resume().on('end', () => done(() => {}));
        });
        req.on('error', () => {});
      });
    await ask('/');
    const once = bytesSent() - before;
    expect(once).toBeGreaterThan(100_000);
    expect(once).toBeLessThan(100_500);
    const end = await ask('/open');
    const open = bytesSent() - before - once;
    expect(open).toBeGreaterThan(5_000);
    expect(open).toBeLessThan(5_500);
    end();
    await new Promise((done) => server.close(done));
    expect(bytesSent() - before).toBe(once + open);
  });
});
