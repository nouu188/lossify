import type { SortAnswer } from '../../contracts/api';
import { arrange } from './sort-order';
import type { ListedPicture } from './sort-order';
import {
  afterReading,
  choiceOf,
  countOf,
  decided,
  handedOver,
  hasAnswers,
  helpingIn,
  isHeld,
  LEASE_MS,
  letIn,
  LOOKING_MS,
  nextPortion,
  SHORT_LEASE_MS,
  turnOf,
  withAnswers,
  withHidden,
  withoutOut,
} from './sort-portions';
import type { Looked, PortionState, StoredPortion } from './sort-portions';

const NOW = Date.UTC(2026, 11, 24, 20);
const portion = (
  position: number,
  more: Partial<PortionState> = {},
): PortionState => ({
  id: `p${position}`,
  position,
  letters: '....',
  takenById: null,
  takenAt: null,
  answeredAt: null,
  ...more,
});
const answered = (by: string, ago: number) => ({
  takenById: by,
  takenAt: new Date(NOW - 7_200_000),
  answeredAt: new Date(NOW - ago),
});
const looking = (by: string, ago: number) => ({
  takenById: by,
  takenAt: new Date(NOW - ago),
});

describe('turnOf', () => {
  it('spreads what was seen over the evening, whenever people stop', () => {
    for (const n of [8, 75, 250])
      for (const done of [3, Math.ceil(n / 4), Math.ceil(n / 2)]) {
        const seen = Array.from({ length: n }, (_, i) => i)
          .sort((a, b) => turnOf(a) - turnOf(b))
          .slice(0, done)
          .sort((a, b) => a - b);
        const gaps = [-1, ...seen].map((from, i) => (seen[i] ?? n) - from - 1);
        expect(Math.max(...gaps)).toBeLessThanOrEqual(2.7 * (n / done));
      }
  });
});

describe('nextPortion', () => {
  const next = (all: PortionState[], after?: string) =>
    nextPortion(all, 'an', NOW, after)?.id ?? null;

  it('gives a fresh one, never what somebody else has', () => {
    expect(next([portion(0), portion(1)])).toBe('p0');
    const taken = portion(0, answered('ha', 60_000));
    expect(next([taken, portion(1)])).toBe('p1');
  });

  it('goes on where the person stopped', () => {
    const mine = portion(1, { letters: '10..', ...answered('an', 60_000) });
    expect(next([portion(0), mine])).toBe('p1');
  });

  it('gives what somebody left once the fresh ones are gone, and what did not load last', () => {
    const left = portion(1, { letters: '10..', ...answered('ha', LEASE_MS) });
    expect(next([portion(0), left])).toBe('p0');
    expect(next([portion(0, { letters: '1111' }), left])).toBe('p1');
    const failed = portion(0, { letters: '11!1' });
    expect(next([failed, portion(1, { letters: '10..' })])).toBe('p1');
    expect(next([failed])).toBe('p0');
  });

  it('waits for the last ones only while somebody is at them', () => {
    const last = (more: object) => [portion(0, { letters: '1...', ...more })];
    expect(next(last(answered('ha', SHORT_LEASE_MS - 1)))).toBeNull();
    expect(next(last(answered('ha', SHORT_LEASE_MS)))).toBe('p0');
    // Opened the link and did nothing.
    expect(next([portion(0, looking('ha', LOOKING_MS - 1))])).toBeNull();
    expect(next([portion(0, looking('ha', LOOKING_MS))])).toBe('p0');
  });

  it('has nothing where everything was seen or put aside', () => {
    expect(next([portion(0, { letters: '10x2nwa' })])).toBeNull();
  });

  it('nobody has a portion of somebody who left the club', () => {
    const left = portion(0, { takenAt: new Date(NOW) });
    expect(isHeld(left, NOW)).toBe(false);
  });

  it('one picture that does not load never holds a person up', () => {
    const failed = portion(0, { letters: '11!1', ...answered('an', 1_000) });
    // The last one, never reported.
    const missed = portion(1, { letters: '111.', ...answered('an', 1_000) });
    expect(next([failed, portion(2)], 'p0')).toBe('p2');
    expect(next([missed, portion(2)], 'p1')).toBe('p2');
    // It is not theirs to try again, but after a reload they have the same.
    expect(next([failed], 'p0')).toBeNull();
    expect(next([failed])).toBe('p0');
  });

  it('gives forty people at once forty different ones', () => {
    const all = Array.from({ length: 75 }, (_, i) => portion(i));
    const given = Array.from({ length: 40 }, (_, k) => {
      const one = nextPortion(all, `m${k}`, NOW)!;
      Object.assign(one, looking(`m${k}`, 0));
      return one.id;
    });
    expect(new Set(given).size).toBe(40);
  });
});

it('helping are those who have pictures in front of them, each of them once', () => {
  const all = [
    portion(0, answered('m1', 1000)),
    portion(1, answered('m1', 1000)),
    portion(2, answered('m2', SHORT_LEASE_MS)),
    // The next portion, before its first answer.
    portion(3, looking('m3', 0)),
    portion(4, looking('m4', LOOKING_MS)),
  ];
  expect(helpingIn(all, NOW)).toBe(2);
});

describe('withAnswers', () => {
  const say = (
    letters: string,
    answers: [number, SortAnswer][],
    isTheirs = true,
  ) =>
    withAnswers(
      letters,
      answers.map(([at, answer]) => ({ at, answer })),
      isTheirs,
    );

  it('whoever has the portion decides, and may take everything back', () => {
    const first = say('....', [
      [0, 'choose'],
      [1, 'skip'],
      [2, 'best'],
    ]);
    expect(first).toBe('102.');
    const then: [number, SortAnswer][] = [
      [0, 'skip'],
      [2, 'choose'],
    ];
    expect(say(first, then)).toBe('001.');
    expect(say('..', [[7, 'skip']])).toBe('..');
  });

  it('late answers only fill what is open, and yes wins over no', () => {
    const late: [number, SortAnswer][] = [
      [0, 'skip'],
      [1, 'choose'],
      [2, 'skip'],
    ];
    expect(say('10..', late, false)).toBe('110.');
    expect(say('2...', [[0, 'choose']], false)).toBe('2...');
  });

  it('a picture failed when two people tried, however often a request comes', () => {
    const body: [number, SortAnswer][] = [
      [0, 'failed'],
      [1, 'failed'],
      [2, 'failed'],
    ];
    expect(say('.1?', body)).toBe('!1x');
    expect(say('!1x', body)).toBe('!1x');
    expect(handedOver('!.1x')).toBe('?.1x');
    // Late: somebody else is trying it now.
    expect(say('?.', body, false)).toBe('?.');
  });

  it('takes an answer about a picture that loaded after all', () => {
    const answers: [number, SortAnswer][] = [
      [0, 'skip'],
      [1, 'choose'],
      [2, 'choose'],
      [3, 'best'],
    ];
    expect(say('!?xn', answers)).toBe('0112');
  });
});

it('the word of an admin stays, whoever answers after it', () => {
  const now = decided('1.0', 0, 'skip');
  expect(now).toBe('3.0');
  const again = [{ at: 0, answer: 'best' as const }];
  expect(withAnswers(now, again, true)).toBe('3.0');
  expect(withAnswers(now, again, false)).toBe('3.0');
  expect(decided(now, 0, 'best')).toBe('5.0');
  expect(decided('1', 0, 'choose')).toBe('4');
});

it('counts what people can see, and the rest for itself', () => {
  expect(countOf([{ letters: '.!?0345' }, { letters: '12nxxwab' }])).toEqual({
    pictures: 9,
    seen: 6,
    chosen: 4,
    best: 2,
    failed: 2,
    waiting: 1,
  });
  const [skip, choose, best] = ['skip', 'choose', 'best'];
  expect([...'.012345xa'].map(choiceOf)).toEqual(
    [null, skip, choose, best, skip, choose, best, null, null], // prettier-ignore
  );
  expect(['.!nxwaefg', '0', '4', 'b', 'h'].map(hasAnswers)).toEqual([
    false,
    true,
    true,
    true,
    true,
  ]);
});

describe('a new look into the folders', () => {
  const id = (n: number) => `made-up-picture-${n}`;
  const pic = (n: number, more: Partial<ListedPicture> = {}) => ({
    driveId: id(n),
    resourceKey: null,
    name: `IMG_${n}.JPG`,
    takenAt: null,
    camera: null,
    checksum: null,
    mimeType: 'image/jpeg',
    hasPreview: true,
    folderId: 'f',
    albumId: 'raw',
    ...more,
  });
  const pics = (...ns: number[]) => ns.map((n) => pic(n));
  const none = new Set<string>();
  const raw = new Set(['raw']);
  const looked = (files: ListedPicture[], more: Partial<Looked> = {}) => ({
    files,
    pictures: arrange(files).pictures,
    whole: raw,
    settled: none,
    known: none,
    ...more,
  });
  const stored = (letters: string): StoredPortion[] => [
    {
      id: 'a',
      albumId: 'raw',
      pictures: [...letters].map((_, i) => pic(i + 1)),
      letters,
    },
  ];
  const reading = (
    letters: string,
    files: ListedPicture[],
    more?: Partial<Looked>,
    max?: number,
  ) => {
    const before = stored(letters);
    const known = new Set(before[0].pictures.map((ref) => ref.driveId));
    return afterReading(before, looked(files, { known, ...more }), max);
  };

  it('loses no answer: only what nobody has seen goes with its file, and it comes back', () => {
    const now = (files: ListedPicture[], more?: Partial<Looked>) =>
      reading('.12n', files, more).changed;
    expect(now(pics(1, 2, 3, 4))).toEqual([{ id: 'a', letters: '.12.' }]);
    expect(now([])).toEqual([{ id: 'a', letters: 'n12n' }]);
    // Half a look takes nothing out.
    const half = now(pics(4), { whole: none });
    expect(half).toEqual([{ id: 'a', letters: '.12.' }]);
    const blind = [pic(1, { hasPreview: false }), ...pics(2, 3)];
    expect(now(blind)).toEqual([{ id: 'a', letters: 'n12n' }]);
  });

  it('new files join while people sort, and wait once all was seen, unless their album is new', () => {
    const letters = (then: string, more: Partial<Looked>) =>
      reading(then, pics(1, 2, 3), more).added.map((p) => p.letters);
    expect(letters('.1', { settled: raw })).toEqual(['.']);
    expect(letters('01', { settled: raw })).toEqual(['w']);
    expect(letters('01', {})).toEqual(['.']);
    const back = reading('0n', pics(1, 2), { settled: raw });
    expect(back.changed).toEqual([{ id: 'a', letters: '0w' }]);
    expect(letIn('0wx1b')).toBe('0..1b');
  });

  it('stores ids and keys, nothing else that Google says', () => {
    const file = pic(5, { resourceKey: '0-k', checksum: 'c', camera: 'A' });
    const { added } = afterReading([], looked([file]));
    expect(added).toEqual([
      {
        albumId: 'raw',
        letters: '.',
        pictures: [{ driveId: id(5), resourceKey: '0-k' }],
      },
    ]);
  });

  it('takes no more than fits beside what is there', () => {
    const files = pics(1, 2, 3, 4, 5);
    const { added, isFull } = reading('01', files, {}, 4);
    expect(added.flatMap((p) => p.pictures)).toHaveLength(2);
    expect(isFull).toBe(true);
    const same = reading('01', pics(1, 2), {}, 2);
    expect(same.isFull).toBe(false);
  });

  it('leaves alone what is out', () => {
    expect(reading('ch', pics(1, 2))).toEqual({
      changed: [],
      added: [],
      isFull: false,
    });
  });

  it('takes out what is named, brings the rest back, and counts a picture of two albums once', () => {
    const both = (a: string, b: string): StoredPortion[] => [
      ...stored(a),
      { ...stored(b)[0], id: 'b', albumId: 'two' },
    ];
    const now = (a: string, b: string, out: string[] = []) => {
      const changed = withoutOut(both(a, b), (albumId, driveId) =>
        out.includes(`${albumId} ${driveId}`),
      );
      const of = (one: string) => changed.find((p) => p.id === one)?.letters;
      return [of('a') ?? a, of('b') ?? b];
    };
    // The one that says more: the word of an admin, a yes, a no, not seen yet, not there. Else the first.
    expect(now('.0113.', '1241.n')).toEqual(['abc13.', '124cae']);
    expect(now('c', 'b')).toEqual(['1', 'b']);
    expect(now('1', '1', [`raw ${id(1)}`])).toEqual(['c', '1']);
    expect(now('1', '1', [`raw ${id(1)}`, `two ${id(1)}`])).toEqual(['c', 'c']);
  });
});

describe('withHidden', () => {
  const each = (letters: string, hide: boolean) =>
    [...letters].reduce((all, _, i) => withHidden(all, i, hide), letters);

  it('hides every kind of picture and brings it back as it was', () => {
    expect(each('.!?012nxw345', true)).toBe('aaabcdefghij');
    expect(each('aaabcdefghij', false)).toBe('...012nxw345');
    expect(withHidden('1', 0, false)).toBe('1');
    expect(withHidden('1', 9, true)).toBe('1');
  });

  it('is counted nowhere, given to nobody, and no late answer brings it back', () => {
    expect(countOf([{ letters: 'aaabcdefghij' }])).toMatchObject({
      pictures: 0,
      failed: 0,
      waiting: 0,
    });
    const hidden = portion(0, { letters: 'ab1' });
    expect(nextPortion([hidden], 'an', NOW)).toBeNull();
    const late = [
      { at: 0, answer: 'best' as const },
      { at: 1, answer: 'failed' as const },
    ];
    expect(withAnswers('ab', late, true)).toBe('ab');
    expect(withAnswers('ab', late, false)).toBe('ab');
  });
});
