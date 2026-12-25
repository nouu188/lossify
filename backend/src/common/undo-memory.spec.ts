import { because } from '../contracts/problems';
import { AppError, staleVersion } from './app-error';
import { UNDO_MS, UndoMemory } from './undo-memory';
import type { UndoData, UndoSubject } from './undo-memory';

const lost: UndoData['removed-person'] = {
  role: 'member',
  createdAt: new Date(0),
  places: [],
  stretches: [],
  takes: [],
  replies: [],
  removedAt: new Date(0),
  gear: [],
  pollAnswers: [],
};
const about = (more: Partial<UndoSubject> = {}): UndoSubject => ({
  workspaceId: 'club',
  spaceId: 'show',
  memberId: 'linh',
  ...more,
});

describe('UndoMemory', () => {
  let undo: UndoMemory;
  const keep = (subject = about(), by = 'tam') =>
    undo.keep('removed-person', subject, by, lost).undoId;
  const use = (undoId: string, subject = about()) =>
    undo.use('removed-person', subject, undoId, (data) =>
      Promise.resolve(data),
    );
  const TOO_LATE = { status: 404, code: 'not-found' };

  beforeEach(() => {
    jest.useFakeTimers();
    undo = new UndoMemory();
  });
  afterEach(() => {
    undo.onModuleDestroy();
    jest.useRealTimers();
  });

  it('gives back what was kept, once', async () => {
    const undoId = keep();
    await expect(use(undoId)).resolves.toBe(lost);
    await expect(use(undoId)).rejects.toMatchObject(TOO_LATE);
  });

  it('lets only the first of two clicks through', async () => {
    const undoId = keep();
    const both = await Promise.allSettled([use(undoId), use(undoId)]);
    expect(both.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
  });

  it('knows an id only for the same thing', async () => {
    const undoId = keep();
    for (const other of [
      about({ memberId: 'an' }),
      about({ spaceId: 'other' }),
      about({ workspaceId: 'other' }),
      about({ rehearsalId: 'r1' }),
    ])
      await expect(use(undoId, other)).rejects.toMatchObject(TOO_LATE);
    await expect(
      undo.use('replaced-reply', about(), undoId, () => Promise.resolve()),
    ).rejects.toMatchObject(TOO_LATE);
    await expect(use(undoId)).resolves.toBe(lost);
  });

  it('forgets everything after 15 minutes', async () => {
    const undoId = keep();
    jest.advanceTimersByTime(UNDO_MS - 1);
    expect(undo.size).toBe(1);
    jest.advanceTimersByTime(1);
    expect(undo.size).toBe(0);
    await expect(use(undoId)).rejects.toMatchObject(TOO_LATE);
  });

  it('refuses an old id also when the timer is late, as after sleep', async () => {
    const undoId = keep();
    jest.setSystemTime(Date.now() + UNDO_MS);
    expect(undo.size).toBe(1);
    await expect(use(undoId)).rejects.toMatchObject(TOO_LATE);
  });

  it('keeps it for another try after a failure, but not after an answer', async () => {
    const undoId = keep();
    const fail = (error: Error) =>
      undo.use('removed-person', about(), undoId, () => Promise.reject(error));
    await expect(fail(new Error('disk full'))).rejects.toThrow('disk full');
    const answer = staleVersion({});
    await expect(fail(answer)).rejects.toBe(answer);
    await expect(use(undoId)).rejects.toMatchObject(TOO_LATE);
  });

  it('keeps it when there is no room, for when somebody has made some', async () => {
    const undoId = keep();
    const full = new AppError(
      409,
      'limit/reached',
      because('album/max', { max: 30 }),
    );
    await expect(
      undo.use('removed-person', about(), undoId, () => Promise.reject(full)),
    ).rejects.toBe(full);
    await expect(use(undoId)).resolves.toBe(lost);
    // The time goes on.
    const late = keep();
    await expect(
      undo.use('removed-person', about(), late, () => Promise.reject(full)),
    ).rejects.toBe(full);
    jest.advanceTimersByTime(UNDO_MS);
    expect(undo.size).toBe(0);
  });

  it('forgets a person, a show or a club that is gone, and nothing else', async () => {
    const stays = keep(about({ memberId: 'an', spaceId: 'other' }));
    keep();
    undo.forget({ memberId: 'linh' });
    keep(about({ memberId: 'an' }));
    undo.forget({ spaceId: 'show' });
    expect(undo.size).toBe(1);
    await expect(
      use(stays, about({ memberId: 'an', spaceId: 'other' })),
    ).resolves.toBe(lost);
    keep();
    undo.forget({ workspaceId: 'club' });
    expect(undo.size).toBe(0);
  });

  it('keeps a kind that leaves out by itself who was removed, but not what is theirs to use', () => {
    const own = about({ memberId: 'tam', rehearsalId: 'r1' });
    const setTime = {} as UndoData['set-time'];
    undo.keep('set-time', own, 'tam', setTime, ['linh']);
    undo.keep('gear', about({ memberId: 'tam' }), 'tam', { rows: [] }, [
      'linh',
    ]);
    undo.forget({ spaceId: 'show', memberId: 'linh' }, 'set-time');
    expect(undo.size).toBe(1);
    undo.forget({ spaceId: 'show', memberId: 'tam' });
    expect(undo.size).toBe(0);
  });

  it('forgets what has words of somebody who left in it, whoever it belongs to', async () => {
    const own = about({ memberId: 'tam' });
    const gear = (subject: UndoSubject, people: string[]) =>
      undo.keep('gear', subject, 'tam', { rows: [] }, people).undoId;
    gear(own, ['an', 'linh']);
    const stays = [
      { subject: own, undoId: gear(own, ['an']) },
      { subject: { ...own, spaceId: 'other' }, undoId: '' },
    ];
    stays[1].undoId = gear(stays[1].subject, ['linh']);
    undo.forget({ spaceId: 'show', memberId: 'linh' });
    expect(undo.size).toBe(2);
    for (const { subject, undoId } of stays)
      await expect(
        undo.use('gear', subject, undoId, () => Promise.resolve('there')),
      ).resolves.toBe('there');
    // Out of the whole club.
    gear({ ...own, spaceId: 'other' }, ['linh']);
    undo.forget({ memberId: 'linh' });
    expect(undo.size).toBe(0);
  });

  it('says that something has changed since, and only about that', async () => {
    const answered = about({ rehearsalId: 'r1' });
    const [changed, other] = [answered, about({ rehearsalId: 'r2' })].map(
      (subject) => ({ subject, undoId: keep(subject) }),
    );
    undo.outdate(answered);
    await expect(use(changed.undoId, answered)).rejects.toMatchObject({
      status: 409,
      code: 'conflict/stale-version',
    });
    // Said once. After that it is like any undo that was used.
    await expect(use(changed.undoId, answered)).rejects.toMatchObject(TOO_LATE);
    await expect(use(other.undoId, other.subject)).resolves.toBe(lost);
    // An answer that is written after that has its own undo.
    await expect(use(keep(answered), answered)).resolves.toBe(lost);
  });

  it('is found by what it would bring back, as long as it can be used', async () => {
    const tam = about({ memberId: 'tam' });
    const parts = { songs: [], inShow: new Map<string, number>() };
    const { undoId } = undo.keep('removed-parts', tam, 'tam', parts);
    const find = (subject = tam, isIt = (data: unknown) => data === parts) =>
      undo.find('removed-parts', subject, isIt);
    expect(find()).toBe(undoId);
    expect(find(tam, () => false)).toBeNull();
    expect(find(about({ memberId: 'an' }))).toBeNull();
    expect(undo.find('gear', tam, () => true)).toBeNull();
    undo.renameParts('club', new Map());
    expect(find()).toBeNull();

    const next = undo.keep('removed-parts', tam, 'tam', parts);
    expect(find()).toBe(next.undoId);
    await undo.use('removed-parts', tam, next.undoId, () => Promise.resolve());
    expect(find()).toBeNull();
    undo.keep('removed-parts', tam, 'tam', parts);
    jest.setSystemTime(Date.now() + UNDO_MS);
    expect(find()).toBeNull();
  });

  it('is outdated for parts and things to bring once a club has other names for them', async () => {
    const own = about({ memberId: 'tam' });
    const thing = undo.keep('gear', own, 'tam', { rows: [] });
    const none = { songs: [], inShow: new Map<string, number>() };
    const part = undo.keep('removed-parts', own, 'tam', none);
    const removal = keep();
    undo.renameParts('other', new Map());
    undo.renameParts('club', new Map());
    const used = [
      undo.use('gear', own, thing.undoId, () => Promise.resolve()),
      undo.use('removed-parts', own, part.undoId, () => Promise.resolve()),
    ];
    for (const use of used)
      await expect(use).rejects.toMatchObject({ status: 409 });
    await expect(use(removal)).resolves.toBe(lost);
  });

  it('brings a deleted song back with the names that its parts have by then', async () => {
    const subject = { workspaceId: 'club', spaceId: 'show', songId: 'a' };
    const part = (name: string) => ({ id: name, name, memberIds: ['an'] });
    const song = { parts: [part('Trống'), part('Sáo trúc')] };
    const data = { song, takes: [] } as unknown as UndoData['deleted-song'];
    const { undoId } = undo.keep('deleted-song', subject, 'tam', data);
    undo.renameParts('other', new Map([['trống', 'Percussion']]));
    undo.renameParts('club', new Map([['trống', 'Drums']]));
    const back = await undo.use('deleted-song', subject, undoId, (kept) =>
      Promise.resolve(kept.song.parts),
    );
    expect(back).toEqual([
      { id: 'Trống', name: 'Drums', memberIds: ['an'] },
      part('Sáo trúc'),
    ]);
  });

  it('is not outdated by what the person who can use it says about themselves', async () => {
    const own = about({ memberId: 'tam', rehearsalId: 'r1' });
    const undoId = keep(own);
    undo.outdate(own);
    await expect(use(undoId, own)).resolves.toBe(lost);
  });

  it('keeps a deleted song for itself, whoever is taken out of the show', async () => {
    const song = { workspaceId: 'club', spaceId: 'show', songId: 'a' };
    const data = { song: {}, takes: [] } as unknown as UndoData['deleted-song'];
    const { undoId } = undo.keep('deleted-song', song, 'tam', data);
    undo.forget({ memberId: 'linh' });
    const bring = (subject: UndoSubject) =>
      undo.use('deleted-song', subject, undoId, (kept) =>
        Promise.resolve(kept),
      );
    await expect(bring({ ...song, songId: 'b' })).rejects.toMatchObject(
      TOO_LATE,
    );
    await expect(bring(song)).resolves.toBe(data);
    undo.keep('deleted-song', song, 'tam', data);
    undo.forget({ spaceId: 'show' });
    expect(undo.size).toBe(0);
  });

  it('holds a fixed number for one person, and drops only their oldest of the same kind', async () => {
    const answered = about({ rehearsalId: 'r1' });
    const answer = () =>
      undo.keep('replaced-reply', answered, 'tam', {
        before: null,
        writtenAt: null,
        rehearsal: { startsAt: new Date(0), endsAt: new Date(1), location: '' },
      }).undoId;
    const removal = keep();
    const ofSomebodyElse = keep(about(), 'chu');
    const first = answer();
    for (let i = 0; i < 100; i++) answer();
    expect(undo.size).toBe(102);
    await expect(
      undo.use('replaced-reply', answered, first, () => Promise.resolve()),
    ).rejects.toMatchObject(TOO_LATE);
    await expect(use(removal)).resolves.toBe(lost);
    await expect(use(ofSomebodyElse)).resolves.toBe(lost);
  });
});
