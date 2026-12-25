/**
 * RFC 5545 text of a subscribed calendar. Pure: the same events always give the same bytes, which is
 * what makes the ETag of the feed useful.
 */

export interface IcsEvent {
  id: string;
  /** Goes up with every edit (the row's version). */
  sequence: number;
  /** When anything the event shows was last changed. */
  modifiedAt: Date;
  startsAt: Date;
  endsAt: Date;
  summary: string;
  location: string;
  description: string;
}

const MAX_OCTETS = 75;

/**
 * Every time is UTC, so nothing refers to this. It is here because a calendar needs at least one
 * component (RFC 5545 §3.6), and a new member has no events yet: some apps refuse an empty one.
 */
const UTC_ZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:UTC',
  'BEGIN:STANDARD',
  'DTSTART:19700101T000000',
  'TZOFFSETFROM:+0000',
  'TZOFFSETTO:+0000',
  'END:STANDARD',
  'END:VTIMEZONE',
];

/** TEXT value: line breaks become \n and control characters, which strict readers reject, are dropped. */
function text(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n\t]/gu, '')
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\n/g, '\\n');
}

/** 2026-12-03T12:00:00.000Z → 20261203T120000Z */
const utc = (date: Date): string =>
  date.toISOString().replace(/[-:]|\.\d{3}/g, '');

/** The limit counts bytes, not characters, and a Vietnamese letter takes up to three. */
function fold(line: string): string {
  let out = '';
  let octets = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char);
    if (octets + size > MAX_OCTETS) {
      out += '\r\n ';
      octets = 1;
    }
    out += char;
    octets += size;
  }
  return out;
}

function eventLines(event: IcsEvent): string[] {
  return [
    'BEGIN:VEVENT',
    `UID:${event.id}@lossify`,
    `SEQUENCE:${event.sequence}`,
    // Without a METHOD, DTSTAMP means "last revised", not "now" (RFC 5545 §3.8.7.2).
    `DTSTAMP:${utc(event.modifiedAt)}`,
    `LAST-MODIFIED:${utc(event.modifiedAt)}`,
    `DTSTART:${utc(event.startsAt)}`,
    `DTEND:${utc(event.endsAt)}`,
    `SUMMARY:${text(event.summary)}`,
    ...(event.location ? [`LOCATION:${text(event.location)}`] : []),
    `DESCRIPTION:${text(event.description)}`,
    'END:VEVENT',
  ];
}

export function buildCalendar(name: string, events: IcsEvent[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Lossify//Club calendar//EN',
    `NAME:${text(name)}`,
    `X-WR-CALNAME:${text(name)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    ...UTC_ZONE,
    ...events.flatMap(eventLines),
    'END:VCALENDAR',
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join('');
}
