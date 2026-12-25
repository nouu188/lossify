import type { OnlineDatabase } from '../../src/database/online/online-database';

const servers = new Set<OnlineDatabase>();
/** Two that take over at the same moment would both think that they have it, until one saves or looks. */
let last: Promise<unknown> = Promise.resolve();

/**
 * Only for `yarn test:online`. A test starts a second server while the first one still runs, and asks both. Online the second
 * one would take over and the first would be out for a minute, so here each one lets go as soon as the other is asked.
 * online-database.spec.ts tests what happens without this.
 */
export function takeTurns(online: OnlineDatabase): void {
  const inside = online as unknown as {
    ready: () => Promise<boolean>;
    close: () => Promise<void>;
  };
  const ready = inside.ready.bind(online);
  inside.ready = () => {
    if (online.isMine) return ready();
    const turn = last.then(async () => {
      for (const other of servers)
        if (other !== online && other.isMine) await other.release();
      return ready();
    });
    last = turn.catch(() => {});
    return turn;
  };
  const close = inside.close.bind(online);
  inside.close = () => {
    servers.delete(online);
    return close();
  };
  servers.add(online);
}

/** After a script has changed something: a server finds that out by itself within ten seconds. */
export async function everybodyLooks(): Promise<void> {
  for (const online of servers) await online.look();
}
