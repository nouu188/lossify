import type { RequestHandler } from 'express';
import { gzip } from 'node:zlib';

/** Below this the answer gets hardly smaller. */
const FROM_BYTES = 1_000;

/**
 * Smaller answers, for a host that counts every byte it sends (COMPRESS). Only JSON, which is sent in one piece: live updates
 * have to arrive at once, and a picture gets no smaller.
 */
export function compress(): RequestHandler {
  return (req, res, next) => {
    const { json } = res;
    res.json = (body: unknown) => {
      res.vary('Accept-Encoding');
      const text = JSON.stringify(body) as string | undefined;
      if (
        text === undefined ||
        text.length < FROM_BYTES ||
        !req.acceptsEncodings('gzip')
      )
        return json.call(res, body);
      // Away from the thread that answers everybody.
      gzip(text, (error, small) => {
        if (res.headersSent) return;
        if (error) return void json.call(res, body);
        const type = res.get('Content-Type') ?? 'application/json';
        res.type(type).setHeader('Content-Encoding', 'gzip');
        res.send(small);
      });
      return res;
    };
    next();
  };
}
