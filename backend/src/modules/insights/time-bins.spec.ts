import { DAY, HOUR } from '../../contracts/logic';
import { sortIntoBins, timeBins } from './time-bins';

const HCM = 'Asia/Ho_Chi_Minh';
const at = (iso: string) => Date.parse(iso);
const fromOf = (bins: { from: string }[]) => bins.map((b) => b.from);

describe('timeBins', () => {
  it('gives the last eight weeks from Monday, the running one last', () => {
    const wednesday = at('2026-12-23T20:00:00+07:00');
    const bins = timeBins('weeks', wednesday, HCM);
    expect(fromOf(bins)).toEqual([
      '2026-11-02',
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
      '2026-12-07',
      '2026-12-14',
      '2026-12-21',
    ]);
    expect(bins[7].start).toBe(at('2026-12-21T00:00:00+07:00'));
    expect(bins[7].end).toBe(at('2026-12-28T00:00:00+07:00'));
  });

  it('starts a week on Monday at midnight in club time, not on Sunday', () => {
    const lastWeek = (iso: string) => timeBins('weeks', at(iso), HCM)[7].from;
    expect(lastWeek('2026-12-20T23:59:59+07:00')).toBe('2026-12-14');
    expect(lastWeek('2026-12-21T00:00:00+07:00')).toBe('2026-12-21');
    // The same moment is still Sunday further west.
    const [here, there] = [HCM, 'Europe/Berlin'].map(
      (tz) => timeBins('weeks', at('2026-12-21T00:00:00+07:00'), tz)[7].from,
    );
    expect([here, there]).toEqual(['2026-12-21', '2026-12-14']);
  });

  it('gives the last twelve months over the turn of the year', () => {
    const bins = timeBins('months', at('2026-03-31T12:00:00+07:00'), HCM);
    expect(fromOf(bins)).toEqual([
      '2025-04-01',
      '2025-05-01',
      '2025-06-01',
      '2025-07-01',
      '2025-08-01',
      '2025-09-01',
      '2025-10-01',
      '2025-11-01',
      '2025-12-01',
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
    ]);
    expect(bins[11].end).toBe(at('2026-04-01T00:00:00+07:00'));
  });

  it('leaves no gap and no overlap when the clock changes', () => {
    for (const tz of ['Europe/Berlin', 'America/New_York', 'Australia/Sydney'])
      for (const now of ['2026-04-12T10:00:00Z', '2026-11-08T10:00:00Z'])
        for (const range of ['weeks', 'months'] as const) {
          const bins = timeBins(range, at(now), tz);
          bins
            .slice(1)
            .forEach((bin, i) => expect(bin.start).toBe(bins[i].end));
        }
    // Berlin: the last Sunday of March has 23 hours, the last Sunday of October 25.
    const week = (now: string) => {
      const last = timeBins('weeks', at(now), 'Europe/Berlin')[7];
      return last.end - last.start;
    };
    expect(week('2026-03-25T12:00:00Z')).toBe(7 * DAY - HOUR);
    expect(week('2026-10-21T12:00:00Z')).toBe(7 * DAY + HOUR);
  });
});

describe('sortIntoBins', () => {
  it('puts a moment on the border into the later bin and leaves out what is outside', () => {
    const bins = timeBins('weeks', at('2026-12-23T20:00:00+07:00'), HCM);
    const rows = [
      '2026-11-01T23:59:59+07:00',
      '2026-11-02T00:00:00+07:00',
      '2026-12-20T23:59:59+07:00',
      '2026-12-21T00:00:00+07:00',
      '2026-12-28T00:00:00+07:00',
    ];
    const sorted = sortIntoBins(bins, rows, (row) => new Date(row));
    expect(sorted.map((bin) => bin.length)).toEqual([1, 0, 0, 0, 0, 0, 1, 1]);
    expect(sorted[7]).toEqual([rows[3]]);
  });
});
