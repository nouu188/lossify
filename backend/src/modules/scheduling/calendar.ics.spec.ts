import { buildCalendar } from './calendar.ics';
import type { IcsEvent } from './calendar.ics';

const event = (over: Partial<IcsEvent> = {}): IcsEvent => ({
  id: '0198c7a2-0000-7000-8000-000000000001',
  sequence: 3,
  modifiedAt: new Date('2026-12-01T08:09:10.123Z'),
  startsAt: new Date('2026-12-03T12:00:00Z'),
  endsAt: new Date('2026-12-03T14:00:00Z'),
  summary: 'Rehearsal: Winter Show',
  location: 'Studio X',
  description: 'Bring cables',
  ...over,
});

const unfold = (ics: string) => ics.replace(/\r\n /g, '');
/** The value of a property of the first event, as written (still escaped). */
const prop = (ics: string, name: string) =>
  unfold(ics)
    .split('\r\n')
    .find((line) => line.startsWith(`${name}:`))
    ?.slice(name.length + 1);

describe('buildCalendar', () => {
  it('writes the whole calendar with CRLF line ends and UTC times', () => {
    expect(buildCalendar('Lossify: Club', [event()])).toBe(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Lossify//Club calendar//EN',
        'NAME:Lossify: Club',
        'X-WR-CALNAME:Lossify: Club',
        'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
        'X-PUBLISHED-TTL:PT1H',
        'BEGIN:VTIMEZONE',
        'TZID:UTC',
        'BEGIN:STANDARD',
        'DTSTART:19700101T000000',
        'TZOFFSETFROM:+0000',
        'TZOFFSETTO:+0000',
        'END:STANDARD',
        'END:VTIMEZONE',
        'BEGIN:VEVENT',
        'UID:0198c7a2-0000-7000-8000-000000000001@lossify',
        'SEQUENCE:3',
        'DTSTAMP:20261201T080910Z',
        'LAST-MODIFIED:20261201T080910Z',
        'DTSTART:20261203T120000Z',
        'DTEND:20261203T140000Z',
        'SUMMARY:Rehearsal: Winter Show',
        'LOCATION:Studio X',
        'DESCRIPTION:Bring cables',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ].join('\r\n'),
    );
  });

  it('is still a valid calendar before anything is planned', () => {
    // RFC 5545 §3.6 wants at least one component.
    const ics = buildCalendar('Club', []);
    expect(ics).toContain('\r\nBEGIN:VTIMEZONE\r\n');
    expect(ics).not.toContain('VEVENT');
  });

  it('leaves an empty location out', () => {
    const ics = buildCalendar('Club', [event({ location: '' })]);
    expect(ics).not.toContain('LOCATION');
  });

  it('escapes backslash, semicolon, comma and every kind of line break', () => {
    const ics = buildCalendar('A, B; C', [
      event({ description: 'a\\b; c, d\ne\r\nf\rg' }),
    ]);
    expect(prop(ics, 'DESCRIPTION')).toBe('a\\\\b\\; c\\, d\\ne\\nf\\ng');
    expect(prop(ics, 'X-WR-CALNAME')).toBe('A\\, B\\; C');
  });

  it('cannot be made to write extra lines, and drops control characters', () => {
    const ics = buildCalendar('Club', [
      event({ summary: 'x\r\nEND:VEVENT\u0000\u0007\ty' }),
    ]);
    expect(prop(ics, 'SUMMARY')).toBe('x\\nEND:VEVENT\ty');
    expect(ics.match(/^END:VEVENT\r$/gm)).toHaveLength(1);
  });

  it('folds at exactly 75 octets', () => {
    const room = 75 - 'SUMMARY:'.length;
    const fits = buildCalendar('Club', [event({ summary: 'x'.repeat(room) })]);
    expect(fits).toContain(`SUMMARY:${'x'.repeat(room)}\r\n`);
    const over = buildCalendar('Club', [
      event({ summary: 'x'.repeat(room + 1) }),
    ]);
    expect(over).toContain(`SUMMARY:${'x'.repeat(room)}\r\n x\r\n`);
  });

  it('counts octets, not characters, and never splits a character', () => {
    const summary = 'Đừng Làm Trái Tim Anh Đau 🎸 '.repeat(12).trim();
    const ics = buildCalendar('Club', [event({ summary })]);
    const lines = ics.split('\r\n');
    const lengths = lines.map((line) => Buffer.byteLength(line));
    expect(Math.max(...lengths)).toBeLessThanOrEqual(75);
    expect(Math.max(...lengths)).toBeGreaterThan(71);
    // Each physical line is valid UTF-8 by itself: a split character would come back as U+FFFD.
    for (const line of lines) {
      expect(Buffer.from(line).toString()).toBe(line);
    }
    expect(ics).not.toContain('\uFFFD');
    expect(prop(ics, 'SUMMARY')).toBe(summary);
  });

  it('gives the same bytes for the same events', () => {
    expect(buildCalendar('Club', [event()])).toBe(
      buildCalendar('Club', [event()]),
    );
  });
});
