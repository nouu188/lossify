import { BACKSTAGE } from '../../contracts/constants';

/** A progressive picture has about ten. Hundreds would keep a phone busy for minutes. */
const MOST_SCANS = 20;

const JFIF = Buffer.from('ffe000104a46494600010100000100010000', 'hex');
const START = Buffer.from([0xff, 0xd8]);
const END = Buffer.from([0xff, 0xd9]);

export interface CleanJpeg {
  bytes: Buffer;
  width: number;
  height: number;
}

/**
 * Proves that this is one JPEG from its first to its last byte and writes it anew with only what draws the picture:
 * tables, frame, scans. Everything else goes: place and time (EXIF), notes, colour profiles, small pictures inside, and
 * whatever hangs on after the end. null for anything else. It does not decode, so no picture library is needed.
 */
export function cleanJpeg(input: Buffer): CleanJpeg | null {
  if (!input.subarray(0, 2).equals(START)) return null;
  const parts: Buffer[] = [START, JFIF];
  let size: { width: number; height: number } | null = null;
  let scans = 0;
  let at = 2;
  while (at + 4 <= input.length) {
    if (input[at] !== 0xff) return null;
    const marker = input[at + 1];
    if (marker === 0xff) {
      // Fill bytes before a marker are allowed.
      at++;
      continue;
    }
    const length = input.readUInt16BE(at + 2);
    const next = at + 2 + length;
    if (length < 2 || next > input.length) return null;
    const segment = input.subarray(at, next);
    at = next;

    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) continue;
    if (marker === 0xdb || marker === 0xc4 || marker === 0xdd) {
      parts.push(segment);
    } else if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      // Two frames would be two answers to "how large is it?".
      if (size || length < 11) return null;
      const [bits, components] = [segment[4], segment[9]];
      size = {
        height: segment.readUInt16BE(5),
        width: segment.readUInt16BE(7),
      };
      const longest = Math.max(size.width, size.height);
      const shortest = Math.min(size.width, size.height);
      if (bits !== 8 || (components !== 1 && components !== 3)) return null;
      // A small file can claim to be huge and fill the memory of whoever opens it.
      if (shortest === 0 || longest > BACKSTAGE.longSide) return null;
      parts.push(segment);
    } else if (marker === 0xda) {
      if (!size || ++scans > MOST_SCANS) return null;
      const end = endOfScan(input, at);
      if (end === null) return null;
      parts.push(segment, input.subarray(at, end));
      at = end;
      if (input[at + 1] === 0xd9)
        return { bytes: Buffer.concat([...parts, END]), ...size };
    } else return null;
  }
  return null;
}

/** Where the drawing of a scan stops: the next marker that is neither a stuffed byte nor a restart. */
function endOfScan(input: Buffer, from: number): number | null {
  let at = input.indexOf(0xff, from);
  while (at >= 0 && at + 1 < input.length) {
    const next = input[at + 1];
    if (next !== 0x00 && !(next >= 0xd0 && next <= 0xd7) && next !== 0xff)
      return at;
    at = input.indexOf(0xff, at + (next === 0xff ? 1 : 2));
  }
  return null;
}
