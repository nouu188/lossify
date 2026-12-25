import {
  applyChange,
  mergeIntervals,
  subtractIntervals,
} from '../../contracts/logic';
import type { Interval } from '../../contracts/logic';
import { difference, helpAfter, startOfToday } from './free-time-help';
import type { Help } from './free-time-help';

type Hours = [start: number, end: number];
const intervals = (list: Hours[]): Interval[] =>
  list.map(([start, end]) => ({ start, end }));
const hours = (list: Interval[]): Hours[] =>
  list.map(({ start, end }) => [start, end]);

const tam = { memberId: 'tam', name: 'Tam' };
const chu = { memberId: 'chu', name: 'Chu' };
type By = typeof tam | null;

/** The free time of one person, changed as AvailabilityService does it. Times are hours, and today begins at 0. */
function person(...said: Hours[]) {
  let blocks = mergeIntervals(intervals(said));
  let help: Help | null = null;
  let today = 0;
  let now = 0;
  const ahead = () => blocks.filter((b) => b.end > today);
  const change = (by: By, gone: Hours[], incoming: Hours[]) => {
    const prev = ahead();
    blocks = applyChange(blocks, {
      remove: intervals(gone),
      add: intervals(incoming),
    });
    help = helpAfter(help, {
      by: by ? [by] : [],
      prev,
      next: ahead(),
      own: intervals([...gone, ...incoming]),
      today,
      now,
    });
  };
  return {
    add: (by: By, ...incoming: Hours[]) => change(by, [], incoming),
    remove: (by: By, gone: Hours) => change(by, [gone], []),
    move: (by: By, from: Hours, to: Hours) => change(by, [from], [to]),
    /** From here on it is this hour. */
    clock: (hour: number, dayStart = 0) => {
      now = hour;
      today = dayStart;
    },
    blocks: () => hours(blocks),
    help: () => {
      if (!help) return null;
      const { added, removed } = difference(help.before, ahead(), today, now);
      const by = help.writers.map((w) => w.name);
      return { by, added: hours(added), removed: hours(removed) };
    },
    row: () => help,
  };
}

describe('help with free time', () => {
  it('names what helpers added and took away, and keeps the word of the person', () => {
    const linh = person([18, 21]);
    linh.add(tam, [32, 36]);
    linh.remove(chu, [18, 21]);
    expect(linh.help()).toEqual({
      by: ['Tam', 'Chu'],
      added: [[32, 36]],
      removed: [[18, 21]],
    });
    expect(linh.row()?.before).toEqual(intervals([[18, 21]]));
  });

  it('is nothing while the person changes their own free time', () => {
    const linh = person([18, 21]);
    linh.add(null, [32, 36]);
    linh.remove(null, [18, 21]);
    expect(linh.row()).toBeNull();
  });

  it('is nothing when a helper marks what is marked already, and names nobody for it', () => {
    const linh = person([18, 21]);
    linh.add(tam, [18, 21], [19, 20]);
    expect(linh.row()).toBeNull();
    linh.add(tam, [32, 36]);
    linh.clock(1);
    linh.add(chu, [33, 34]);
    expect(linh.help()?.by).toEqual(['Tam']);
    expect(linh.row()?.at).toEqual(new Date(0));
  });

  it('names a helper once, the latest last, and counts from the latest change', () => {
    const linh = person();
    linh.add(tam, [18, 21]);
    linh.add(chu, [32, 36]);
    linh.clock(2);
    linh.add(tam, [42, 45]);
    expect(linh.help()?.by).toEqual(['Chu', 'Tam']);
    expect(linh.row()?.at).toEqual(new Date(2));
  });

  it('is gone once a helper has put everything back', () => {
    const linh = person([18, 21]);
    linh.remove(tam, [18, 21]);
    linh.add(tam, [32, 36]);
    linh.add(chu, [18, 21]);
    linh.remove(chu, [32, 36]);
    expect(linh.row()).toBeNull();
  });

  it('names only the hours of the helper in a block that was joined', () => {
    const linh = person([12, 13.5]);
    linh.add(tam, [8, 12]);
    expect(linh.blocks()).toEqual([[8, 13.5]]);
    expect(linh.help()?.added).toEqual([[8, 12]]);
    // Back as it was: the block goes, and the person's own part of it comes again.
    linh.remove(chu, [8, 13.5]);
    linh.add(chu, [12, 13.5]);
    expect(linh.row()).toBeNull();
  });

  describe('when the person changes something', () => {
    it('all of a block that they correct is their word', () => {
      const linh = person();
      linh.add(tam, [18, 21]);
      linh.move(null, [18, 21], [19, 21]);
      expect(linh.row()).toBeNull();
    });

    it('one hour of an evening is their word, and the rest still waits for it', () => {
      const linh = person();
      linh.add(tam, [18, 22]);
      linh.remove(null, [19, 20]);
      expect(linh.blocks()).toEqual([
        [18, 19],
        [20, 22],
      ]);
      expect(linh.help()?.added).toEqual([
        [18, 19],
        [20, 22],
      ]);
      // The same hour again, and it is their word that they are free then.
      linh.add(null, [19, 20]);
      expect(linh.blocks()).toEqual([[18, 22]]);
      expect(linh.help()?.added).toEqual([
        [18, 19],
        [20, 22],
      ]);
      linh.add(null, [18, 19], [20, 22]);
      expect(linh.row()).toBeNull();
    });

    it('keeps the hours of a helper open beside those that they correct', () => {
      const linh = person([13, 18]);
      linh.add(tam, [18, 22]);
      linh.remove(null, [13, 14]);
      expect(linh.blocks()).toEqual([[14, 22]]);
      expect(linh.help()?.added).toEqual([[18, 22]]);
    });

    it('keeps their word as few blocks, however small the steps in which they say it', () => {
      const linh = person();
      linh.add(tam, [32, 36]);
      for (let hour = 7; hour < 22; hour++) linh.add(null, [hour, hour + 1]);
      expect(linh.row()?.before).toEqual(intervals([[7, 22]]));
    });

    it('keeps the rest as it was', () => {
      const linh = person([10, 12]);
      linh.add(tam, [18, 21], [32, 36]);
      linh.remove(tam, [10, 12]);
      linh.remove(null, [18, 21]);
      linh.add(null, [42, 45]);
      expect(linh.help()).toEqual({
        by: ['Tam'],
        added: [[32, 36]],
        removed: [[10, 12]],
      });
      expect(linh.row()?.before).toEqual(
        intervals([
          [10, 12],
          [42, 45],
        ]),
      );
    });

    it('is not their word yet for the hours that a helper took away and that they leave out', () => {
      const linh = person([18, 22]);
      linh.remove(tam, [18, 22]);
      expect(linh.help()?.removed).toEqual([[18, 22]]);
      linh.add(null, [18, 20]);
      expect(linh.help()?.removed).toEqual([[20, 22]]);
      linh.remove(null, [20, 22]);
      expect(linh.row()).toBeNull();
    });

    it('leaves the hours of the helper beside theirs to the helper', () => {
      const linh = person();
      linh.add(tam, [18, 21]);
      linh.add(null, [16, 18]);
      expect(linh.blocks()).toEqual([[16, 21]]);
      expect(linh.help()?.added).toEqual([[18, 21]]);
    });

    it('is only about what they touched, also beside a block that a helper took away', () => {
      const linh = person([18, 21]);
      linh.remove(tam, [18, 21]);
      linh.add(null, [21, 23]);
      linh.add(null, [9, 11]);
      linh.remove(null, [21, 23]);
      expect(linh.help()?.removed).toEqual([[18, 21]]);
    });

    it('is only the hours that they mark inside a block of the helper', () => {
      const linh = person();
      linh.add(tam, [18, 21]);
      linh.add(null, [19, 20]);
      expect(linh.blocks()).toEqual([[18, 21]]);
      expect(linh.help()?.added).toEqual([
        [18, 19],
        [20, 21],
      ]);
    });
  });

  describe('goes by itself', () => {
    it('not while the evening is running, and then names all of it', () => {
      const linh = person();
      linh.clock(19.1);
      linh.add(tam, [18, 21]);
      expect(linh.help()?.added).toEqual([[18, 21]]);
      linh.clock(21);
      expect(linh.help()?.added).toEqual([]);
    });

    it('so that the next change by a helper begins anew', () => {
      const linh = person();
      linh.add(tam, [18, 21]);
      linh.clock(25, 24);
      linh.add(chu, [42, 45]);
      expect(linh.help()).toEqual({
        by: ['Chu'],
        added: [[42, 45]],
        removed: [],
      });
    });

    it('and the next change by the person deletes the row', () => {
      const linh = person();
      linh.add(tam, [18, 21]);
      linh.clock(25, 24);
      linh.add(null, [42, 45]);
      expect(linh.row()).toBeNull();
    });

    it('and what the person had said before today is not kept', () => {
      const linh = person([18, 21], [42, 45], [66, 69]);
      linh.add(tam, [90, 93]);
      linh.clock(25, 24);
      linh.add(tam, [114, 117]);
      expect(linh.row()?.before).toEqual(
        intervals([
          [42, 45],
          [66, 69],
        ]),
      );
    });

    it('for the part before midnight of a night', () => {
      const linh = person([-2, 1]);
      linh.move(tam, [-2, 1], [-2, 0]);
      expect(linh.help()?.removed).toEqual([[0, 1]]);
    });
  });

  it('holds for any changes in any order: what is put back is the word of the person, and Undo makes it again', () => {
    let seed = 7;
    const upTo = (n: number) =>
      (seed = (seed * 1103515245 + 12345) % 2 ** 31) % n;
    for (let round = 0; round < 2000; round++) {
      const linh = person();
      const word = () => {
        const { added = [], removed = [] } = linh.help() ?? {};
        const [come, gone] = [intervals(added), intervals(removed)];
        const blocks = intervals(linh.blocks());
        const back = applyChange(blocks, { add: gone, remove: come });
        const again = applyChange(back, { add: come, remove: gone });
        expect(again).toEqual(blocks);
        return hours(back);
      };
      for (let step = 0; step < 6; step++) {
        const by = [null, tam, chu][upTo(3)];
        const start = upTo(140) / 2;
        const hoursOfStep: Hours = [start, start + (1 + upTo(12)) / 2];
        const blocks = linh.blocks();
        const block = blocks[upTo(blocks.length + 1)] ?? hoursOfStep;
        const before = word();
        const kind = ['remove', 'move', 'add'][upTo(3)];
        if (kind === 'remove') linh.remove(by, block);
        else if (kind === 'move') linh.move(by, block, hoursOfStep);
        else linh.add(by, hoursOfStep);
        const named = {
          remove: [block],
          move: [block, hoursOfStep],
          add: [hoursOfStep],
        }[kind];
        const said = linh.row()?.before;
        if (said) expect(hours(said)).toEqual(word());
        const own = by ? [] : intervals(named ?? []);
        const free = intervals(linh.blocks());
        const ownFree = subtractIntervals(free, subtractIntervals(free, own));
        expect(word()).toEqual(
          hours(applyChange(intervals(before), { remove: own, add: ownFree })),
        );
      }
    }
  });
});

describe('startOfToday', () => {
  it('is midnight in the time zone of the club', () => {
    const lateInHanoi = Date.parse('2026-12-24T23:30:00+07:00');
    expect(startOfToday('Asia/Ho_Chi_Minh', lateInHanoi)).toBe(
      Date.parse('2026-12-24T00:00:00+07:00'),
    );
    expect(startOfToday('UTC', lateInHanoi)).toBe(
      Date.parse('2026-12-24T00:00:00Z'),
    );
  });
});
