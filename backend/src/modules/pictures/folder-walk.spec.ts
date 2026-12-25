import { Logger } from '@nestjs/common';
import { MINUTE } from '../../contracts/logic';
import { OutboundClient } from '../music/outbound.client';
import type { Fetch } from '../music/outbound.client';
import { DriveApi, FOLDER } from './drive-api';
import { FILES_MAX, FOLDERS_MAX, FolderWalk } from './folder-walk';

const KEY = 'sEcReT';
const SHORTCUT = 'application/vnd.google-apps.shortcut';
const PREFIX = 'made-up-id-of-';
const id = (what: string | number) => `${PREFIX}${what}`;

type File = Record<string, unknown>;
const jpg = (n: number, more: File = {}): File => ({
  id: id(n),
  name: `IMG_${n}.JPG`,
  mimeType: 'image/jpeg',
  hasThumbnail: true,
  md5Checksum: `m${n}`,
  imageMediaMetadata: { time: '2026:12:20 19:41:07', cameraModel: 'A7' },
  ...more,
});
const many = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => jpg(from + i));
const sub = (name: string): File => ({ id: id(name), name, mimeType: FOLDER });
const always = () => true;

/** A folder with these files, or the status that Google answers with. */
type Folders = Record<string, File[] | number>;
type Answer = (url: URL) => Response | null;

describe('FolderWalk', () => {
  const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  beforeEach(() => warn.mockClear());
  afterEach(() => jest.useRealTimers());
  afterAll(() => jest.restoreAllMocks());

  const google = (folders: Folders, before: Answer = () => null) => {
    const answer = (url: URL): Response => {
      const itself = url.pathname.split('/files/').at(1);
      const inside = /^'([^']+)'/.exec(url.searchParams.get('q') ?? '')?.[1];
      const files = folders[(itself ?? inside)!.replace(PREFIX, '')] ?? 404;
      if (typeof files === 'number')
        return new Response('{}', { status: files });
      if (itself) return Response.json({ name: itself, mimeType: FOLDER });
      const from = Number(url.searchParams.get('pageToken') ?? 0);
      const to = from + Number(url.searchParams.get('pageSize'));
      return Response.json({
        files: files.slice(from, to),
        ...(to < files.length && { nextPageToken: String(to) }),
      });
    };
    const fetch = jest.fn<Promise<Response>, Parameters<Fetch>>((input) => {
      const url = input as URL;
      return Promise.resolve(before(url) ?? answer(url));
    });
    const env = { GOOGLE_DRIVE_API_KEY: KEY };
    return { fetch, drive: new DriveApi(new OutboundClient(fetch), env) };
  };
  const walkOf = (...albums: string[]) =>
    new FolderWalk(
      albums.map((name) => ({
        albumId: name,
        driveId: id(name),
        resourceKey: null,
      })),
    );
  const walked = async (folders: Folders, ...albums: string[]) => {
    const walk = walkOf(...albums);
    const { drive, fetch } = google(folders);
    return { walk, fetch, trouble: await walk.run(drive, always) };
  };

  it('needs four questions for 3,000 pictures in one folder', async () => {
    const { drive, fetch } = google({ raw: many(3000) });
    const walk = walkOf('raw');
    const steps: number[] = [];
    expect(await walk.run(drive, always, (n) => steps.push(n))).toBeNull();
    expect(steps).toEqual([1000, 2000, 3000]);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect([walk.isDone, walk.isWhole('raw')]).toEqual([true, true]);
    expect(walk.files).toHaveLength(3000);
    expect(walk.files[0]).toEqual({
      driveId: id(0),
      resourceKey: null,
      albumId: 'raw',
      folderId: id('raw'),
      name: 'IMG_0.JPG',
      mimeType: 'image/jpeg',
      checksum: 'm0',
      takenAt: '2026:12:20 19:41:07',
      camera: 'A7',
      hasPreview: true,
    });
  });

  it('goes through folders in folders, also in a circle, in the order they were found', async () => {
    const { walk } = await walked(
      {
        raw: [sub('an'), sub('ha'), jpg(1)],
        an: [jpg(2), sub('raw')],
        ha: [jpg(3), sub('late')],
        late: [jpg(4)],
      },
      'raw',
    );
    expect(walk.files.map((file) => file.name)).toEqual(
      [1, 2, 3, 4].map((n) => `IMG_${n}.JPG`),
    );
    expect(walk.isDone).toBe(true);
  });

  it('follows shortcuts to folders and pictures, and to nothing else', async () => {
    const link = (to: string, targetMimeType: string): File => ({
      id: id(`link-${to}`),
      name: to,
      mimeType: SHORTCUT,
      shortcutDetails: {
        targetId: id(to),
        targetMimeType,
        targetResourceKey: 'k',
      },
    });
    const { walk } = await walked(
      {
        raw: [
          link('an', FOLDER),
          link('7', 'image/jpeg'),
          link('doc', 'application/vnd.google-apps.document'),
        ],
        an: [jpg(2)],
      },
      'raw',
    );
    expect(
      walk.files.map(({ driveId, resourceKey }) => [driveId, resourceKey]),
    ).toEqual([
      [id(7), 'k'],
      [id(2), null],
    ]);
  });

  it('counts videos, and takes no strange id and no clock that was never set', async () => {
    const { walk } = await walked(
      {
        raw: [
          jpg(1, { hasThumbnail: false, imageMediaMetadata: undefined }),
          jpg(2, { imageMediaMetadata: { time: '0000:00:00 00:00:00' } }),
          jpg(3, { id: "x' or '1'='1" }),
          { id: id('v'), name: 'a.mp4', mimeType: 'video/mp4' },
        ],
      },
      'raw',
    );
    expect(walk.videos).toBe(1);
    expect(
      walk.files.map(({ hasPreview, takenAt }) => [hasPreview, takenAt]),
    ).toEqual([
      [false, null],
      [true, null],
    ]);
  });

  it('knows an album that is not shared from an empty one, and counts closed folders inside', async () => {
    const { walk, trouble } = await walked(
      { raw: [sub('gone'), jpg(1)], empty: [] },
      'raw',
      'shut',
      'empty',
    );
    expect([trouble, walk.isDone, walk.closedFolders]).toEqual([null, true, 1]);
    expect([...walk.closed]).toEqual(['shut']);
    expect(['raw', 'shut', 'empty'].map((one) => walk.isWhole(one))).toEqual([
      true,
      false,
      true,
    ]);
    expect(walk.files).toHaveLength(1);
  });

  it('stops at once when Google is busy, and goes on where it was', async () => {
    jest.useFakeTimers({ now: 0, doNotFake: ['nextTick', 'setImmediate'] });
    const names = Array.from({ length: 58 }, (_, i) => `s${i}`);
    const folders: Folders = { raw: [...names.map(sub), jpg(1)] };
    names.forEach((name, i) => (folders[name] = [jpg(100 + i)]));
    folders.s0 = 429;
    const { drive, fetch } = google(folders);
    const walk = walkOf('raw');
    expect(await walk.run(drive, always)).toBe('google');
    // Not one question for each folder that is left, and none while Google is left alone.
    expect(await walk.run(drive, always)).toBe('google');
    expect(fetch).toHaveBeenCalledTimes(3);

    jest.setSystemTime(MINUTE + 1);
    folders.s0 = [jpg(100)];
    expect(await walk.run(drive, always)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(61);
    expect([walk.files.length, walk.isDone]).toEqual([59, true]);
    // The one with trouble came last.
    expect(walk.files.at(-1)?.driveId).toBe(id(100));
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not read a large folder from the start again after a break', async () => {
    jest.useFakeTimers({ now: 0, doNotFake: ['nextTick', 'setImmediate'] });
    let isBroken = true;
    const { drive, fetch } = google({ raw: many(5000) }, (url) =>
      isBroken && url.searchParams.get('pageToken') === '3000'
        ? new Response('{}', { status: 503 })
        : null,
    );
    const walk = walkOf('raw');
    expect(await walk.run(drive, always)).toBe('google');
    expect([walk.files.length, walk.found, walk.isWhole('raw')]).toEqual([
      0,
      3000,
      false,
    ]);
    isBroken = false;
    jest.setSystemTime(MINUTE + 1);
    expect(await walk.run(drive, always)).toBeNull();
    expect(walk.files).toHaveLength(5000);
    expect(fetch).toHaveBeenCalledTimes(7);
  });

  it('starts a folder again when Google has forgotten the page, once', async () => {
    let refusals = 1;
    const { drive } = google({ raw: many(1500) }, (url) =>
      url.searchParams.has('pageToken') && refusals-- > 0
        ? new Response('{}', { status: 400 })
        : null,
    );
    const walk = walkOf('raw');
    expect(await walk.run(drive, always)).toBeNull();
    expect(walk.files).toHaveLength(1500);

    refusals = Infinity;
    expect(await walkOf('raw').run(drive, always)).toBe('key');
  });

  it('ends between two questions when it may not go on', async () => {
    let left = 1;
    const { drive } = google({
      raw: [sub('an'), sub('ha')],
      an: many(5),
      ha: many(5, 5),
    });
    const walk = walkOf('raw');
    expect(await walk.run(drive, () => left-- > 0)).toBeNull();
    expect([walk.isDone, walk.files.length]).toEqual([false, 0]);
    left = 1;
    await walk.run(drive, () => left-- > 0);
    expect([walk.isDone, walk.files.length]).toEqual([false, 5]);
    await walk.run(drive, always);
    expect([walk.isDone, walk.files.length]).toEqual([true, 10]);
  });

  it('says so when Google refuses the key, and when there is none', async () => {
    for (const status of [400, 401, 403]) {
      const { trouble, walk } = await walked({ raw: status }, 'raw');
      expect([trouble, walk.isDone]).toEqual(['key', false]);
    }
    const none = { GOOGLE_DRIVE_API_KEY: null };
    const fetch = jest.fn<Promise<Response>, Parameters<Fetch>>();
    const off = new DriveApi(new OutboundClient(fetch), none);
    expect(await walkOf('raw').run(off, always)).toBe('key');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('has an end: by files, by folders, by questions', async () => {
    const page = { files: many(1000), nextPageToken: 'more' };
    const endless = (files: File[]) => (url: URL) =>
      url.searchParams.has('q') ? Response.json({ ...page, files }) : null;
    const full = google({ raw: [] }, endless(page.files));
    const walk = walkOf('raw', 'two');
    await walk.run(full.drive, always);
    expect(walk.files).toHaveLength(FILES_MAX);
    expect([walk.more, walk.isDone]).toEqual(['pictures', true]);
    expect([walk.isWhole('raw'), walk.isWhole('two')]).toEqual([false, false]);
    expect(full.fetch).toHaveBeenCalledTimes(31);

    const names = Array.from({ length: 200 }, (_, i) => `s${i}`);
    const tree: Folders = { raw: names.map(sub) };
    for (const name of names) tree[name] = [];
    const wide = await walked(tree, 'raw');
    expect([wide.walk.more, wide.walk.isWhole('raw')]).toEqual([
      'folders',
      false,
    ]);
    expect(wide.fetch).toHaveBeenCalledTimes(FOLDERS_MAX + 1);

    const empty = google({ raw: [] }, endless([]));
    const nothing = walkOf('raw');
    await nothing.run(empty.drive, always);
    expect([nothing.more, nothing.isDone]).toEqual(['pictures', true]);
  });

  it('asks never where a picture was taken, and has the keys only in headers', async () => {
    const { drive, fetch } = google({ raw: [] });
    const album = { albumId: 'raw', driveId: id('raw'), resourceKey: 'r-k' };
    await new FolderWalk([album]).run(drive, always);
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetch.mock.calls) {
      const { href: address } = url as URL;
      expect(address).toMatch(/^https:\/\/www\.googleapis\.com\/drive\/v3\//);
      expect(address).not.toMatch(/sEcReT|r-k|location/);
      const headers = new Headers(init?.headers);
      expect(headers.get('x-goog-drive-resource-keys')).toBe(
        `${id('raw')}/r-k`,
      );
    }
  });
});
