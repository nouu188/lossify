import { takeBack } from './take-back';

const ref = (driveId: string, resourceKey: string | null = null) => ({
  driveId,
  resourceKey,
});
/** An album of single pictures, one letter for each. */
const files = (ids: string, name = '') => ({
  id: 'x',
  name,
  folderId: null as string | null,
  folderKey: null as string | null,
  files: [...ids].map((id) => ref(id)),
});
const folder = (folderKey: string | null = null, name = '') => ({
  ...files('', name),
  folderId: 'F',
  folderKey,
});
type Album = ReturnType<typeof files>;
const ids = (album: Album | null) =>
  album && album.files.map((file) => file.driveId).join('');

describe('taking back a change of an album', () => {
  it('an added album goes, unless somebody put more into it', () => {
    expect(takeBack(null, files('AB'), files('AB', 'renamed'))).toBeNull();
    expect(ids(takeBack(null, files('AB'), files('ABC')))).toBe('C');
    expect(takeBack(null, files('AB'), null)).toBeNull();
    expect(takeBack(null, folder(), folder())).toBeNull();
  });

  it('a removed album comes back as it was', () => {
    const [poster, shared] = [files('ABC', 'Poster'), folder('k')];
    expect(takeBack(poster, null, null)).toEqual(poster);
    expect(takeBack(shared, null, null)).toEqual(shared);
  });

  it('pictures that were added go, the name of now stays', () => {
    const now = files('ABCDE', 'new');
    const back = takeBack(files('AB'), files('ABCD'), now);
    expect(back).toEqual(files('ABE', 'new'));
  });

  it.each(['012', '210', '102', '120', '021', '201'])(
    'pictures removed one after the other come back in their order (%s)',
    (order) => {
      // ABCD: takes off A, then B, then D.
      const steps = [
        [files('ABCD'), files('BCD')],
        [files('BCD'), files('CD')],
        [files('CD'), files('C')],
      ];
      const back = [...order].reduce<Album | null>((now, step) => {
        const [before, after] = steps[Number(step)];
        return takeBack(before, after, now);
      }, files('C'));
      expect(ids(back)).toBe('ABCD');
    },
  );

  it('none is lost when somebody else undoes in between, and the newest first keeps every place', () => {
    // ABCD: one takes off B, another one A.
    const b = [files('ABCD'), files('ACD')] as const;
    const a = [files('ACD'), files('CD')] as const;
    expect(ids(takeBack(...b, takeBack(...a, files('CD'))))).toBe('ABCD');
    expect(ids(takeBack(...a, takeBack(...b, files('CD'))))).toBe('BACD');
  });

  it('the last picture took the album along: either undo brings it back', () => {
    const first = [files('AB', 'P'), files('B', 'P')] as const;
    const last = [files('B', 'P'), null] as const;
    expect(ids(takeBack(...first, takeBack(...last, null)))).toBe('AB');
    expect(ids(takeBack(...last, takeBack(...first, null)))).toBe('AB');
    expect(takeBack(...first, null)?.name).toBe('P');
  });

  it('a picture that somebody pasted again is not there twice', () => {
    expect(ids(takeBack(files('AB'), files('B'), files('BA')))).toBe('BA');
  });

  it('a new key goes again, a newer one stays', () => {
    const withKey = (key: string | null) => ({
      ...files(''),
      files: [ref('A', key)],
    });
    const key = (now: string) =>
      takeBack(withKey(null), withKey('k'), withKey(now))?.files[0].resourceKey;
    expect(key('k')).toBeNull();
    expect(key('newer')).toBe('newer');
    expect(takeBack(folder(), folder('k'), folder('k', 'N'))).toEqual(
      folder(null, 'N'),
    );
    expect(takeBack(folder(), folder('k'), folder('z'))).toEqual(folder('z'));
    expect(takeBack(folder(), folder('k'), null)).toBeNull();
  });
});
