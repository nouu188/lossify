import { zip } from './zip';
import type { ZipFile } from './zip';

const packed = async (files: ZipFile[]) => {
  // eslint-disable-next-line @typescript-eslint/require-await
  async function* all() {
    yield* files;
  }
  const parts: Buffer[] = [];
  for await (const part of zip(all())) parts.push(part);
  return Buffer.concat(parts);
};

it('writes the zip that unzip and Python have opened', async () => {
  const files = [
    {
      name: '2026-12-26/18-42-07.jpg',
      at: new Date('2026-12-26T18:42:07Z'),
      bytes: Buffer.from('one'),
    },
    // After midnight it is still the evening before, the time of the file is the real one.
    {
      name: '2026-12-26/18-42-07-2.jpg',
      at: new Date('2026-12-27T01:30:58Z'),
      bytes: Buffer.from('two!'),
    },
  ];
  // After a change: open the new one with both before putting it here.
  expect((await packed(files)).toString('base64')).toBe(
    [
      'UEsDBBQAAAgAAEOVml3xhmx6AwAAAAMAAAAXAAAAMjAyNi0xMi0yNi8xOC00Mi0wNy5qcGdvbmVQ',
      'SwMEFAAACAAA3QubXTTxqzoEAAAABAAAABkAAAAyMDI2LTEyLTI2LzE4LTQyLTA3LTIuanBndHdv',
      'IVBLAQIUABQAAAgAAEOVml3xhmx6AwAAAAMAAAAXAAAAAAAAAAAAAAAAAAAAAAAyMDI2LTEyLTI2',
      'LzE4LTQyLTA3LmpwZ1BLAQIUABQAAAgAAN0Lm1008as6BAAAAAQAAAAZAAAAAAAAAAAAAAAAADgA',
      'AAAyMDI2LTEyLTI2LzE4LTQyLTA3LTIuanBnUEsFBgAAAAACAAIAjAAAAHMAAAAAAA==',
    ].join(''),
  );
});
