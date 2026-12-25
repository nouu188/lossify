import type { Socket } from 'node:net';

/*
 * What this process has sent since it started, answers as well as what goes to the database online: a host that counts bytes
 * counts all of them (PictureBudget).
 */

const open = new Set<Socket>();
let closed = 0;

/** From now on, whatever goes out on this connection counts. */
export function countSent(socket: Socket): void {
  if (open.has(socket)) return;
  open.add(socket);
  socket.once('close', () => {
    open.delete(socket);
    closed += socket.bytesWritten;
  });
}

export function bytesSent(): number {
  let sum = closed;
  for (const socket of open) sum += socket.bytesWritten;
  return sum;
}
