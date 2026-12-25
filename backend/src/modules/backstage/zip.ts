import { crc32 } from 'node:zlib';

const HEAD = 0x04034b50;
const ENTRY = 0x02014b50;
const END = 0x06054b50;
/** Names are UTF-8. */
const FLAGS = 0x0800;

/** What the header of a file and its entry in the list at the end have in common. */
function facts(name: Buffer, bytes: Buffer, at: Date): Buffer {
  const out = Buffer.alloc(26);
  const [date, time] = dosTime(at);
  out.writeUInt16LE(20, 0); // version needed
  out.writeUInt16LE(FLAGS, 2);
  out.writeUInt16LE(0, 4); // stored: a JPEG does not get smaller
  out.writeUInt16LE(time, 6);
  out.writeUInt16LE(date, 8);
  out.writeUInt32LE(crc32(bytes), 10);
  out.writeUInt32LE(bytes.length, 14);
  out.writeUInt32LE(bytes.length, 18);
  out.writeUInt16LE(name.length, 22);
  return out;
}

const dosTime = (d: Date): [number, number] => [
  ((d.getUTCFullYear() - 1980) << 9) |
    ((d.getUTCMonth() + 1) << 5) |
    d.getUTCDate(),
  (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1),
];
const uint32 = (n: number): Buffer => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(n);
  return out;
};

export interface ZipFile {
  name: string;
  /** Its UTC fields are written as the local time, as zip knows no zone. */
  at: Date;
  bytes: Buffer;
}

/** A zip without compression, one file in memory at a time. For less than 4 GB and 65,535 files. */
export async function* zip(
  files: AsyncIterable<ZipFile>,
): AsyncGenerator<Buffer> {
  const list: Buffer[] = [];
  let at = 0;
  for await (const file of files) {
    const name = Buffer.from(file.name);
    const same = facts(name, file.bytes, file.at);
    const head = Buffer.concat([uint32(HEAD), same, name]);
    // version made by, facts, comment, disk, attributes, where the file begins
    list.push(
      Buffer.concat([
        uint32(ENTRY),
        Buffer.from([20, 0]),
        same,
        Buffer.alloc(10),
        uint32(at),
        name,
      ]),
    );
    at += head.length + file.bytes.length;
    yield head;
    yield file.bytes;
  }
  const entries = Buffer.concat(list);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(list.length, 4);
  end.writeUInt16LE(list.length, 6);
  end.writeUInt32LE(entries.length, 8);
  end.writeUInt32LE(at, 12);
  yield Buffer.concat([entries, uint32(END), end]);
}
