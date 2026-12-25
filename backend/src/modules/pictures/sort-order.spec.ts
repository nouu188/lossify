import { arrange, portionsOf } from './sort-order';
import type { ListedPicture } from './sort-order';

const id = (n: number | string) => `made-up-picture-${n}`;
const pic = (n: number, more: Partial<ListedPicture> = {}): ListedPicture => ({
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
const many = (n: number, one: (i: number) => ListedPicture = pic) =>
  Array.from({ length: n }, (_, i) => one(i));
/** So many seconds after seven in the evening, as a camera writes it. */
const at = (seconds: number) => {
  const time = new Date(Date.UTC(2026, 11, 20, 19, 0, seconds)).toISOString();
  return time.slice(0, 19).replace('T', ' ').replaceAll('-', ':');
};
const names = (files: { name: string }[]) =>
  files.map((file) => file.name.replace(/^IMG_|\.JPG$/g, ''));
const lengths = (portions: unknown[][]) => portions.map((p) => p.length);

describe('arrange', () => {
  it('goes by album and folder, one camera after the other, by its clock, and without a time by name behind', () => {
    const files = [
      pic(10),
      pic(2),
      pic(3, { camera: 'B', takenAt: at(5) }),
      pic(4, { camera: 'A', takenAt: at(90) }),
      pic(5, { camera: 'A', takenAt: at(20) }),
      pic(6, { folderId: 'g', takenAt: at(0) }),
    ];
    expect(names(arrange(files).pictures)).toEqual([
      '5',
      '4',
      '3',
      '2',
      '10',
      '6',
    ]);
  });

  it('counts what it leaves out, each kind for itself', () => {
    const nef = 'image/x-nikon-nef';
    const files = [
      pic(1, { checksum: 'a' }),
      pic(2, { checksum: 'a', folderId: 'sorted', name: 'copy.jpg' }),
      pic(1, { checksum: 'a' }),
      pic(3, { name: 'DSC_0412.NEF', mimeType: nef, checksum: 'r' }),
      pic(4, { name: 'DSC_0412.JPG', checksum: 'j' }),
      // The JPG of the same name lies in another folder: another camera may count the same.
      pic(5, { name: 'DSC_0500.NEF', mimeType: nef }),
      pic(6, { name: 'DSC_0500.JPG', folderId: 'other' }),
      pic(7, { name: 'DSC_1.ARW', hasPreview: false }),
      pic(8, { name: 'DSC_2.ARW', hasPreview: false }),
      pic(9, { name: 'DSC_2.JPG' }),
      pic(20, { name: 'DSC_3.ARW' }),
      pic(21, { name: 'DSC_3.JPG', hasPreview: false }),
    ];
    const { pictures, ...left } = arrange(files);
    expect(pictures.map((file) => file.name)).toEqual([
      'DSC_2.JPG',
      'DSC_3.ARW',
      'DSC_0412.JPG',
      'DSC_0500.NEF',
      'IMG_1.JPG',
      'DSC_0500.JPG',
    ]);
    expect(left).toEqual({ raw: 2, doubles: 2, unreadable: 2 });
  });

  it('keeps what is stored and drops its copies, wherever they lie', () => {
    const copies = [
      pic(51, { checksum: 'a', folderId: 'chosen' }),
      pic(1, { checksum: 'a', folderId: 'camera' }),
      pic(2, { checksum: 'b', folderId: 'camera' }),
    ];
    const kept = (files: ListedPicture[], known: number[]) =>
      names(arrange(files, new Set(known.map(id))).pictures);
    expect(kept(copies, [1])).toEqual(['1', '2']);
    expect(kept(copies, [])).toEqual(['51', '2']);
    // The JPG was uploaded after the RAW file, which people have seen already.
    const late = [pic(3, { name: 'DSC_9.ARW' }), pic(4, { name: 'DSC_9.JPG' })];
    expect(kept(late, [3])).toEqual(['DSC_9.ARW']);
    // What it means that the preview is gone is decided by afterReading.
    expect(kept([pic(5, { hasPreview: false })], [5])).toEqual(['5']);
  });

  it('takes the first of a file that is named twice: a shortcut knows less', () => {
    const shortcut = pic(1, { folderId: 'g', name: 'x' });
    const { pictures } = arrange([pic(1, { checksum: 'a' }), shortcut]);
    expect(pictures).toEqual([{ ...pic(1, { checksum: 'a' }), sticks: false }]);
  });

  it('knows the RAW file beside a picture, also when a shortcut to the picture came first', () => {
    const files = [
      pic(1, { folderId: 'top', name: 'Shortcut' }),
      pic(1, { checksum: 'j', name: 'DSC_1.JPG' }),
      pic(2, { checksum: 'r', name: 'DSC_1.CR3' }),
    ];
    const { pictures, ...left } = arrange(files);
    expect(pictures).toMatchObject([{ driveId: id(1), folderId: 'f' }]);
    expect(left).toEqual({ raw: 1, doubles: 1, unreadable: 0 });
  });
});

describe('portionsOf', () => {
  const some = (
    n: number,
    sticks: (i: number) => boolean = () => false,
    albumId = 'a',
  ) => Array.from({ length: n }, (_, i) => ({ sticks: sticks(i), albumId }));

  it('has about 40 in each, cuts no burst, and everything is in it once', () => {
    let seconds = 0;
    const files = many(3000, (i) => {
      seconds += i % 3 === 0 ? 9 : 1;
      return pic(i, { camera: 'A', takenAt: at(seconds) });
    });
    const portions = portionsOf(arrange(files).pictures);
    expect(new Set(portions.flat().map((file) => file.driveId)).size).toBe(
      3000,
    );
    expect(portions).toHaveLength(72);
    expect(portions.filter(([first]) => first.sticks)).toEqual([]);
    expect(Math.min(...lengths(portions))).toBeGreaterThanOrEqual(14);
    expect(Math.max(...lengths(portions))).toBeLessThanOrEqual(64);
  });

  it.each([
    [0, []],
    [1, [1]],
    [40, [40]],
    [41, [41]],
    [53, [53]],
    [54, [40, 14]],
    [100, [40, 40, 20]],
  ])('%s pictures: %j', (n, expected) => {
    expect(lengths(portionsOf(some(n)))).toEqual(expected);
  });

  it('is never longer than 64, also in a burst without an end', () => {
    const inside = some(64, (i) => i > 39 && i < 51);
    expect(lengths(portionsOf(inside))).toEqual([64]);
    const endless = many(200, (i) => pic(i, { camera: 'A', takenAt: at(i) }));
    const longest = Math.max(...lengths(portionsOf(arrange(endless).pictures)));
    expect(longest).toBeLessThanOrEqual(64);
  });

  it('two folders may share one, two albums never', () => {
    const albums = [
      ...some(41),
      ...some(5, undefined, 'b'),
      ...some(45, undefined, 'c'),
    ];
    expect(portionsOf(albums).map((p) => [p[0].albumId, p.length])).toEqual([
      ['a', 41],
      ['b', 5],
      ['c', 45],
    ]);
    const folders = many(60, (i) => pic(i, { folderId: i < 30 ? 'x' : 'y' }));
    expect(lengths(portionsOf(arrange(folders).pictures))).toEqual([40, 20]);
  });
});
