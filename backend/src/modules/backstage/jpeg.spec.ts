import { BACKSTAGE } from '../../contracts/constants';
import { cleanJpeg } from './jpeg';

const base64 = (...lines: string[]) => Buffer.from(lines.join(''), 'base64');
/** Drawn, 24 by 32. All of them hold nothing but the picture. */
const PROGRESSIVE = base64(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9V',
  'XVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSk',
  'pKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wgARCAAgABgDASIA',
  'AhEBAxEB/8QAGAAAAwEBAAAAAAAAAAAAAAAAAAMEAgX/xAAWAQEBAQAAAAAAAAAAAAAAAAABAgP/',
  '2gAMAwEAAhADEAAAAY2Msl5ZUaCbIzK9GSz/xAAaEAACAwEBAAAAAAAAAAAAAAAAAgEREgMQ/9oA',
  'CAEBAAEFAjDecouTtAjZnanR9FFFH//EABYRAQEBAAAAAAAAAAAAAAAAAAEAEv/aAAgBAwEBPwEJ',
  'gSy3/8QAGBEBAAMBAAAAAAAAAAAAAAAAAQACEQP/2gAIAQIBAT8Bv0xyVdNlgtBCf//EABoQAAIC',
  'AwAAAAAAAAAAAAAAAAAQETEgUWH/2gAIAQEABj8CKU6UqzmH/8QAGhAAAwADAQAAAAAAAAAAAAAA',
  'AAERITFBEP/aAAgBAQABPyEx2zQtreExd6MvzpgslEWhBBB//9oADAMBAAIAAwAAABAPx83/xAAX',
  'EQEBAQEAAAAAAAAAAAAAAAABEQAh/9oACAEDAQE/ELlcIzcbLNd//8QAFxEBAQEBAAAAAAAAAAAA',
  'AAAAAREAEP/aAAgBAgEBPxBJDjErhIb/xAAfEAEAAQQCAwEAAAAAAAAAAAABABEhMWFBoRBRkfD/',
  '2gAIAQEAAT8QgmM3n5mIpERLIwgBsoPt568EEAmrf6kawV2EFxu2/wAzKXV4Nvua+5r7mvuf/9k=',
);
const GREY = base64(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9V',
  'XVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/wAALCAAgABgBAREA/8QAGAAAAwEBAAAA',
  'AAAAAAAAAAAAAAQFAgP/xAAlEAABAgQGAgMAAAAAAAAAAAABAAIDBBETBRIxUWGhIZEUQfD/2gAI',
  'AQEAAD8AjpgSM0WZ7Lqc6+tVwILSQQQR4IKfwiC2JGdEcAbdKA7n76VhTMZgtDWRgAHE5Tz+okpK',
  'aMrGzUJYfDgrInJYsz3mU5Pn1qpWIznyXhrK226cndYtM27RaZt2i0zbtf/Z',
);
/** For printing: four colours, which browsers show in the wrong ones. */
const CMYK = base64(
  '/9j/7gAOQWRvYmUAZAAAAAAA/9sAQwAbEhQXFBEbFxYXHhwbIChCKyglJShROj0wQmBVZWRfVV1b',
  'aniZgWpxkHNbXYW1hpCeo6utq2eAvMm6pseZqKuk/8AAFAgAIAAYBEMRAE0RAFkRAEsRAP/EABkA',
  'AAIDAQAAAAAAAAAAAAAAAAAFAgMEBv/EAC0QAAECBAMHBAIDAAAAAAAAAAEAAgMEERIFEzEUIUFR',
  'YZGhBlJTojJicbHw/9oADgRDAE0AWQBLAAA/AEqTLIumWtuFzzoeYJd1tCaGgPbVaBIzRZfkup11',
  '7aqN7a0qhZXNLXFrgQ4GhB1CoILSQQQRuIKkhNfT0syNMRIzwDlAWgjiePhb8HgtiRnxHAHLpQHm',
  'ePhQjOIAA4oXRJwqUJJ6jlmBkOZaAHl1jqD8t27+ksxmC0NZHAAcTaev+orILjvahLcMnjIzF9C6',
  'G4Ue0Hz/ACsUlNGVjXUJYdzgpvbcOqF0jcRk3Q8wTMO2hNCaHtqnInJYsvzmU6nf21VNjq0oUJDj',
  'GIidiBkOogsO79jzolWIzm0vDWVy26fseauhstFTqUK/YZb4/sVntHJUZr/d4QjYZb4/sUWjkjNf',
  '7vCEbDLfH9ii0ckZr/d4Qv/Z',
);
const FRAME = Buffer.from([0xff, 0xc0]);

/** A segment, as cameras and programs put them into a JPEG. */
const segment = (marker: number, text: string) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(text.length + 2, 2);
  return Buffer.concat([head, Buffer.from(text, 'latin1')]);
};
/** After the first 20 bytes, which only say that this is a JPEG. */
const withInside = (jpeg: Buffer, ...more: Buffer[]) =>
  Buffer.concat([jpeg.subarray(0, 20), ...more, jpeg.subarray(20)]);

describe('cleanJpeg', () => {
  it.each([
    ['in colour, in several passes', PROGRESSIVE],
    ['in grey', GREY],
  ])('leaves a picture %s as it is', (_name, jpeg) => {
    expect(cleanJpeg(jpeg)).toEqual({ bytes: jpeg, width: 24, height: 32 });
  });

  it('takes out place, time, phone, notes and whatever hangs on after the end', () => {
    const sent = Buffer.concat([
      withInside(
        GREY,
        segment(0xe1, 'Exif\0\0TestPhone 10.7769N 106.7009E 2026:12:26 18:42'),
        segment(0xe2, 'ICC_PROFILE\0'),
        segment(0xed, 'Photoshop 3.0\0'),
        segment(0xfe, 'secret note'),
      ),
      Buffer.from('PK\x03\x04<script>alert(1)</script>'),
    ]);
    expect(cleanJpeg(sent)?.bytes).toEqual(GREY);
  });

  it('refuses everything else', () => {
    const others = {
      nothing: '',
      'only a start': '\xff\xd8\xff',
      PNG: '\x89PNG\r\n\x1a\n\0\0\0\rIHDR',
      GIF: 'GIF89a\x01\0\x01\0',
      WebP: 'RIFF\x24\0\0\0WEBPVP8 ',
      SVG: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>',
      PDF: '%PDF-1.4',
    };
    for (const [name, text] of Object.entries(others))
      expect([name, cleanJpeg(Buffer.from(text, 'latin1'))]).toEqual([
        name,
        null,
      ]);
    expect(cleanJpeg(CMYK)).toBeNull();
  });

  it('refuses one that is cut off, wherever', () => {
    for (let length = 0; length < GREY.length; length++)
      expect(cleanJpeg(GREY.subarray(0, length))).toBeNull();
  });

  it('refuses one that would keep a phone busy', () => {
    const at = GREY.indexOf(FRAME);
    const sized = (side: number) => {
      const jpeg = Buffer.from(GREY);
      jpeg.writeUInt16BE(side, at + 5);
      return cleanJpeg(jpeg);
    };
    expect(sized(BACKSTAGE.longSide)?.height).toBe(BACKSTAGE.longSide);
    // A few hundred bytes that say they are a huge picture, or none.
    expect(sized(BACKSTAGE.longSide + 1)).toBeNull();
    expect(sized(0)).toBeNull();

    const frame = GREY.subarray(at, at + 2 + GREY.readUInt16BE(at + 2));
    const twice = [GREY.subarray(0, at), frame, GREY.subarray(at)];
    expect(cleanJpeg(Buffer.concat(twice))).toBeNull();

    const pass = PROGRESSIVE.subarray(
      PROGRESSIVE.lastIndexOf(Buffer.from([0xff, 0xda])),
      -2,
    );
    const passes = (more: number) =>
      cleanJpeg(
        Buffer.concat([
          PROGRESSIVE.subarray(0, -2),
          ...Array<Buffer>(more).fill(pass),
          PROGRESSIVE.subarray(-2),
        ]),
      );
    expect(passes(5)).not.toBeNull();
    expect(passes(300)).toBeNull();
  });

  it('never fails on a damaged one, and what it lets through stays the same the next time', () => {
    let seed = 7;
    const random = (below: number) =>
      (seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff) % below;
    let passed = 0;
    for (let i = 0; i < 5_000; i++) {
      const jpeg = Buffer.from(i % 2 ? GREY : PROGRESSIVE);
      for (let n = 0; n <= random(4); n++)
        jpeg[random(jpeg.length)] = random(4) ? random(256) : 0xff;
      const clean = cleanJpeg(jpeg);
      if (!clean) continue;
      passed++;
      if (!cleanJpeg(clean.bytes)?.bytes.equals(clean.bytes))
        throw new Error(`Not the same again: ${jpeg.toString('base64')}`);
    }
    // A wrong colour is still a picture.
    expect(passed).toBeGreaterThan(100);
  });
});
