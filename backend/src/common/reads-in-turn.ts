import type { RequestHandler } from 'express';

/** Reads of everybody that run at the same time. */
const AT_ONCE = 4;
/** One that is not done by then waits for somebody outside, such as a music service. It holds up nobody any longer. */
const HOLDS_MS = 1_000;
/**
 * Live updates stay open, and /health is for whoever looks after the server. What reads a folder in Google Drive is asked once
 * for everybody who wants it at the same moment, so they all have to get in.
 */
const AT_ANY_TIME =
  /^\/(events|health)\b|\/pictures\/(sort\/names|[^/]+\/files)\/?$/i;

/**
 * After a change all open pages read at the same moment. One after the other they are done earlier on average than all of them
 * together, and whoever saves something meanwhile does not wait for them. Stands before everything that costs: with a tenth
 * of a processor even looking up who asks is a lot.
 *
 * Whoever asks for a hundred things at once gets no more turns than the others. By session, or by address without one.
 */
export function readsInTurn(): RequestHandler {
  let running = 0;
  const waiting = new Map<string, (() => void)[]>();

  const next = () => {
    const [first] = waiting;
    if (!first) return void running--;
    const [who, theirs] = first;
    waiting.delete(who);
    theirs.shift()!();
    if (theirs.length > 0) waiting.set(who, theirs);
  };

  return (req, res, go) => {
    if (req.method !== 'GET' || AT_ANY_TIME.test(req.path)) return go();
    const start = () => {
      // Whoever has left meanwhile needs no answer.
      if (res.destroyed) return next();
      let isOver = false;
      const end = () => {
        if (isOver) return;
        isOver = true;
        clearTimeout(timer);
        // Not at once: SQLite answers without a pause, and new requests have to be read as well.
        setImmediate(next);
      };
      const timer = setTimeout(end, HOLDS_MS).unref();
      res.once('close', end);
      go();
    };
    if (running < AT_ONCE) {
      running++;
      return start();
    }
    const who = req.headers.cookie ?? req.ip ?? '';
    const theirs = waiting.get(who);
    if (theirs) theirs.push(start);
    else waiting.set(who, [start]);
  };
}
