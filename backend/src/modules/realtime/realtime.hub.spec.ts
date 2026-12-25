import { firstValueFrom } from 'rxjs';
import { envSchema } from '../../config/env';
import type { MessageEvent } from '@nestjs/common';
import type { Subscription } from 'rxjs';
import { RealtimeHub } from './realtime.hub';
import type { StreamViewer } from './realtime.hub';

describe('RealtimeHub', () => {
  const change = {
    workspaceId: 'ws',
    entity: 'songs' as const,
    action: 'created' as const,
  };
  const person = (over: Partial<StreamViewer> = {}): StreamViewer => ({
    workspaceId: 'ws',
    memberId: 'm1',
    isWorkspaceAdmin: false,
    managedSpaceIds: new Set(),
    spaceIds: new Set(),
    sessionId: 'session-1',
    sessionEndsAt: new Date(Date.now() + 86_400_000),
    ...over,
  });

  /** An open stream has a timer, and Jest would wait for it after a failed test. */
  const opened: Subscription[] = [];
  afterEach(() => opened.splice(0).forEach((s) => s.unsubscribe()));

  /** Opens a stream and remembers what happened to it. */
  function open(hub: RealtimeHub, viewer: StreamViewer) {
    const seen: { spaceId?: string; ids?: string[]; yours?: true }[] = [];
    const state = { seen, completed: false, error: undefined as unknown };
    const sub = hub.stream(viewer).subscribe({
      next: (e) => e.type === 'change' && seen.push(e.data as object),
      complete: () => (state.completed = true),
      error: (error: unknown) => (state.error = error),
    });
    opened.push(sub);
    return Object.assign(state, { close: () => sub.unsubscribe() });
  }

  it('delivers space events only to viewers who can see that space', () => {
    const hub = new RealtimeHub();
    const stream = open(hub, person({ spaceIds: new Set(['s1']) }));
    hub.publish({ ...change, spaceId: 's2' });
    hub.publish({ ...change, spaceId: 's1' });
    hub.publish({ ...change }); // club-wide event
    hub.publish({ ...change, workspaceId: 'other' });
    expect(stream.seen.map((e) => e.spaceId)).toEqual(['s1', undefined]);
  });

  it('a workspace admin receives every space event of the club', () => {
    const hub = new RealtimeHub();
    const admin = open(hub, person({ isWorkspaceAdmin: true }));
    hub.publish({ ...change, spaceId: 'anything' });
    hub.publish({ ...change, workspaceId: 'other' });
    expect(admin.seen).toHaveLength(1);
  });

  it('tells about a change of free time only that person and whoever may see it', () => {
    const hub = new RealtimeHub();
    const runs = (spaceId: string) =>
      person({
        memberId: `runs-${spaceId}`,
        spaceIds: new Set(['s1', 's2']),
        managedSpaceIds: new Set([spaceId]),
      });
    const streams = {
      self: open(hub, person({ memberId: 'self' })),
      inTheShow: open(hub, person({ spaceIds: new Set(['s1']) })),
      runsTheShow: open(hub, runs('s1')),
      runsAnother: open(hub, runs('s2')),
      admin: open(hub, person({ memberId: 'a', isWorkspaceAdmin: true })),
    };
    hub.publish({
      workspaceId: 'ws',
      entity: 'availability',
      action: 'changed',
      ids: ['self'],
      showIds: ['s1', 's3'],
    });
    const got = Object.entries(streams).filter(([, s]) => s.seen.length > 0);
    expect(got.map(([who]) => who)).toEqual(['self', 'runsTheShow', 'admin']);
    // Which shows they are in stays here.
    expect(JSON.stringify(got.map(([, s]) => s.seen))).not.toContain('s3');
  });

  it('tells about people who join or leave only those who plan, and never whom it was about', () => {
    const hub = new RealtimeHub();
    const plain = open(hub, person());
    const manager = open(
      hub,
      person({ memberId: 'm2', managedSpaceIds: new Set(['s1']) }),
    );
    for (const action of ['created', 'updated', 'deleted'] as const)
      hub.publish({
        workspaceId: 'ws',
        entity: 'members',
        action,
        ids: ['someone'],
      });
    expect(plain.seen).toEqual([
      expect.objectContaining({ action: 'updated' }),
    ]);
    expect(manager.seen).toHaveLength(3);
    expect(JSON.stringify([plain.seen, manager.seen])).not.toContain('someone');
  });

  it('tells about somebody who asks to join only club admins, not even the person', () => {
    const hub = new RealtimeHub();
    const everything = new Set(['s1']);
    const [showAdmin, admin, elsewhere] = [
      open(hub, person({ managedSpaceIds: everything, spaceIds: everything })),
      open(hub, person({ memberId: 'a', isWorkspaceAdmin: true })),
      open(hub, person({ workspaceId: 'other', isWorkspaceAdmin: true })),
    ];
    hub.publish({
      workspaceId: 'ws',
      entity: 'join-requests',
      action: 'changed',
      ids: ['m1'],
    });
    expect([showAdmin, admin, elsewhere].map((s) => s.seen.length)).toEqual([
      0, 1, 0,
    ]);
    expect(JSON.stringify(admin.seen)).not.toContain('m1');
  });

  it('tells only the tab that made a change that it was its own, and nobody which tab it was', () => {
    const hub = new RealtimeHub();
    const [mine, myOther, unnamed, admin] = [
      open(hub, person({ tab: 'tab-1' })),
      open(hub, person({ tab: 'tab-2' })),
      open(hub, person()),
      open(
        hub,
        person({ memberId: 'a', isWorkspaceAdmin: true, tab: 'tab-3' }),
      ),
    ];
    hub.publish({ ...change, origin: 'tab-1' });
    // A script sends no id. That is not the same as a stream without one.
    hub.publish(change);
    expect(mine.seen.map((e) => e.yours)).toEqual([true, undefined]);
    for (const { seen } of [myOther, unnamed, admin])
      expect(seen.map((e) => e.yours)).toEqual([undefined, undefined]);
    const all = [mine, myOther, unnamed, admin].map((s) => s.seen);
    expect(JSON.stringify(all)).not.toContain('tab-');
  });

  it('disconnectMember ends the streams of that member only', () => {
    const hub = new RealtimeHub();
    const kept = open(hub, person({ memberId: 'm2' }));
    const ended = open(hub, person());
    hub.disconnectMember('m1');
    expect([kept.completed, ended.completed]).toEqual([false, true]);
    expect(hub.connectionCount).toBe(1);
  });

  it('disconnectSession leaves the other session of the same person open', () => {
    const hub = new RealtimeHub();
    const laptop = open(hub, person());
    const phone = open(hub, person({ sessionId: 'session-2' }));
    hub.disconnectSession('session-1');
    expect([laptop.completed, phone.completed]).toEqual([true, false]);
  });

  it('a stream ends with its session', () => {
    jest.useFakeTimers();
    try {
      const hub = new RealtimeHub();
      const stream = open(
        hub,
        person({ sessionEndsAt: new Date(Date.now() + 60_000) }),
      );
      jest.advanceTimersByTime(59_000);
      expect(stream.completed).toBe(false);
      jest.advanceTimersByTime(1_000);
      expect(stream.completed).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('says goodbye after its time, so that the page opens the next one at once', () => {
    jest.useFakeTimers();
    try {
      const hub = new RealtimeHub(envSchema.parse({ STREAM_SECONDS: '100' }));
      const seen: MessageEvent[] = [];
      let isOver = false;
      hub.stream(person()).subscribe({
        next: (event) => seen.push(event),
        complete: () => (isOver = true),
      });
      hub.publish(change);
      jest.advanceTimersByTime(89_000);
      expect(isOver).toBe(false);
      expect(seen.map((e) => e.type)).not.toContain('bye');
      jest.advanceTimersByTime(11_000);
      expect(isOver).toBe(true);
      expect(seen.at(-1)).toMatchObject({ type: 'bye', id: hub.lastId });
      expect(seen.filter((e) => e.type === 'bye')).toHaveLength(1);
      expect(hub.connectionCount).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('ends all streams without a goodbye when another process answers from now on', () => {
    const hub = new RealtimeHub();
    const types: unknown[] = [];
    opened.push(hub.stream(person()).subscribe((e) => types.push(e.type)));
    const streams = [open(hub, person()), open(hub, person({ memberId: 'x' }))];
    hub.disconnectAll();
    expect(streams.map((s) => s.completed)).toEqual([true, true]);
    expect(types).toEqual(['hello']);
    expect(open(hub, person()).completed).toBe(false);
  });

  it('begins with another id after something was saved that nobody was told', () => {
    const hub = new RealtimeHub();
    const stream = open(hub, person());
    const before = hub.lastId;
    hub.startOver();
    expect(stream.completed).toBe(true);
    // Otherwise the page would think that it has missed nothing.
    expect(hub.lastId).not.toBe(before);
    expect(hub.lastId.split('-')[0]).toBe(before.split('-')[0]);
  });

  it('refuses the 11th stream of one person until another one closes', () => {
    const hub = new RealtimeHub();
    const own = Array.from({ length: 10 }, () => open(hub, person()));
    const refused = open(hub, person());
    expect(refused.error).toMatchObject({ status: 429, code: 'rate-limited' });
    const other = open(hub, person({ memberId: 'm2' }));
    expect(other.error).toBeUndefined();
    expect(hub.connectionCount).toBe(11);

    own[0].close();
    const again = open(hub, person());
    expect(again.error).toBeUndefined();
    [...own, other, again].forEach((s) => s.close());
    expect(hub.connectionCount).toBe(0);
  });

  it('refuses more than 1000 streams in all', () => {
    const hub = new RealtimeHub();
    const streams = Array.from({ length: 1000 }, (_, i) =>
      open(hub, person({ memberId: `m${i}` })),
    );
    const refused = open(hub, person({ memberId: 'late' }));
    expect(refused.error).toMatchObject({ status: 429, code: 'rate-limited' });
    streams.forEach((s) => s.close());
    expect(hub.connectionCount).toBe(0);
  });

  it('starts with a hello event carrying the epoch and an explicit id', async () => {
    const hub = new RealtimeHub();
    const first = await firstValueFrom(hub.stream(person()));
    expect(first).toMatchObject({ type: 'hello', data: { v: 1 } });
    expect(first.id).toMatch(/^[0-9a-f]+-0$/);
    expect(hub.connectionCount).toBe(0);
  });
});
