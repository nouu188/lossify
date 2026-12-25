import { Logger } from '@nestjs/common';
import { LIMITS } from '../../contracts/api';
import type { DriveRef, FolderViewDto } from '../../contracts/api';
import { HOUR, MINUTE } from '../../contracts/logic';
import { OutboundClient } from '../music/outbound.client';
import type { Fetch } from '../music/outbound.client';
import { DriveApi, FOLDER } from './drive-api';
import { DriveFoldersService } from './drive-folders.service';

const KEY = 'sEcReT';
const folder: DriveRef = { driveId: 'made-up-folder-1', resourceKey: null };
const itself = { name: 'Ảnh đêm diễn', mimeType: FOLDER };
const picture = (i: number, more = {}) => ({
  id: `made-up-picture-${i}`,
  name: `IMG_${i}.jpg`,
  mimeType: 'image/jpeg',
  ...more,
});
const json = (body: unknown) => Response.json(body);
/** `call` counts from 0: the folder itself is the first. */
type Answer = (call: number, url: URL) => Response | Promise<Response>;

/** Never comes. Like fetch, it ends with the signal. */
const silence = (init?: RequestInit) =>
  new Promise<Response>((_, fail) => {
    const { signal } = init!;
    signal!.addEventListener('abort', () => fail(signal!.reason as Error));
  });

describe('DriveFoldersService', () => {
  const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  beforeEach(() => warn.mockClear());
  afterEach(() => jest.useRealTimers());
  afterAll(() => jest.restoreAllMocks());

  const setup = (answer: Answer, key: string | null = KEY) => {
    let calls = 0;
    const fetch = jest.fn<Promise<Response>, Parameters<Fetch>>((url) =>
      Promise.resolve(answer(calls++, url as URL)),
    );
    const outbound = new OutboundClient(fetch);
    const drive = new DriveApi(outbound, { GOOGLE_DRIVE_API_KEY: key });
    const asked = () => fetch.mock.calls.map(([url]) => url as URL);
    return { fetch, asked, service: new DriveFoldersService(drive) };
  };
  const pictures = async (view: Promise<FolderViewDto>) => {
    const seen = await view;
    if (seen.show !== 'pictures') throw new Error(seen.show);
    return seen;
  };

  it('asks nobody without a key', async () => {
    const { service, fetch } = setup(() => json(itself), null);
    expect(service.isOn).toBe(false);
    expect(await service.view(folder)).toEqual({ show: 'google' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks Google in its documented way, with nothing secret in an address', async () => {
    const files = [
      { id: 'made-up-folder-2', name: 'Tổng duyệt', mimeType: FOLDER },
      picture(1, { resourceKey: '0-k' }),
      picture(2, { mimeType: 'video/mp4' }),
      picture(3, { mimeType: 'application/pdf' }),
      picture(4, { mimeType: 'application/zip' }),
      picture(5, { id: "x' or '1'='1" }),
    ];
    const { service, fetch } = setup((call) =>
      json(call === 0 ? itself : { files }),
    );
    const view = service.view({ ...folder, resourceKey: '0-abc' });
    expect(await view).toEqual({
      show: 'pictures',
      name: 'Ảnh đêm diễn',
      files: [
        {
          driveId: 'made-up-picture-1',
          resourceKey: '0-k',
          name: 'IMG_1.jpg',
          type: 'image',
        },
        expect.objectContaining({ resourceKey: null, type: 'video' }),
        expect.objectContaining({ type: 'pdf' }),
      ],
      folders: [
        { driveId: 'made-up-folder-2', resourceKey: null, name: 'Tổng duyệt' },
      ],
      more: false,
    });

    const [first, second] = fetch.mock.calls.map(([url, init]) => {
      const { origin, pathname, searchParams } = url as URL;
      const headers = new Headers(init?.headers);
      expect(origin).toBe('https://www.googleapis.com');
      expect(headers.get('x-goog-api-key')).toBe(KEY);
      expect(headers.get('x-goog-drive-resource-keys')).toBe(
        'made-up-folder-1/0-abc',
      );
      expect(String(url as URL)).not.toMatch(/sEcReT|0-abc/);
      return { pathname, ...Object.fromEntries(searchParams) };
    });
    expect(first).toEqual({
      pathname: '/drive/v3/files/made-up-folder-1',
      fields: 'name,mimeType',
      supportsAllDrives: 'true',
    });
    expect(second).toEqual({
      pathname: '/drive/v3/files',
      q: expect.stringMatching(
        /^'made-up-folder-1' in parents and trashed = false and /,
      ) as string,
      fields: 'nextPageToken,files(id,name,mimeType,resourceKey)',
      orderBy: 'folder,name_natural',
      pageSize: '500',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('takes out of a name what nobody sees and what turns the text around', async () => {
    const names = ['a\u202Egpj.exe', 'Chào\nmừng.jpg', '\u200B'];
    const { service } = setup((call) =>
      json(
        call === 0
          ? { ...itself, name: 'Ảnh\u202Egnp.\u200B\nhai' }
          : { files: names.map((name, i) => picture(i, { name })) },
      ),
    );
    const { name, files } = await pictures(service.view(folder));
    expect(name).toBe('Ảnhgnp. hai');
    expect(files.map((file) => file.name)).toEqual([
      'agpj.exe',
      'Chào mừng.jpg',
      '',
    ]);
  });

  it('goes on until there is no more', async () => {
    const { service, asked } = setup((call) =>
      json(
        call === 0
          ? itself
          : {
              files: [picture(call)],
              nextPageToken: call < 3 ? `t${call}` : undefined,
            },
      ),
    );
    const { files, more } = await pictures(service.view(folder));
    expect([files.length, more]).toEqual([3, false]);
    expect(asked().map((url) => url.searchParams.get('pageToken'))).toEqual([
      null,
      null,
      't1',
      't2',
    ]);
  });

  it('stops at its limit, and says that there is more', async () => {
    const full = setup((call) => {
      const files = Array.from({ length: 500 }, (_, i) =>
        picture(call * 500 + i),
      );
      return json(call === 0 ? itself : { files, nextPageToken: 'next' });
    });
    const { files, more } = await pictures(full.service.view(folder));
    expect([files.length, more]).toEqual([LIMITS.filesPerFolder, true]);
    expect(full.fetch).toHaveBeenCalledTimes(3);

    // Google may send a page without files that still names a next one.
    const endless = setup((call) =>
      json(call === 0 ? itself : { nextPageToken: 'next' }),
    );
    expect(await pictures(endless.service.view(folder))).toMatchObject({
      files: [],
      more: true,
    });
    expect(endless.fetch).toHaveBeenCalledTimes(5);
  });

  it('keeps the first part when a later one fails', async () => {
    const { service } = setup((call) => {
      if (call === 0) return json(itself);
      return call === 1
        ? json({ files: [picture(1)], nextPageToken: 'next' })
        : new Response('', { status: 500 });
    });
    const { files, more } = await pictures(service.view(folder));
    expect([files.length, more]).toEqual([1, true]);
  });

  it.each([
    ['is not there or not shared', new Response('{}', { status: 404 })],
    ['is a file', json({ name: 'a.jpg', mimeType: 'image/jpeg' })],
  ])('says that a folder is closed when it %s', async (_name, answer) => {
    const { service, fetch } = setup(() => answer);
    expect(await service.view(folder)).toEqual({ show: 'closed' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403, 429, 500, 503])(
    'shows the view of Google when it answers %i, and rests only when it is busy',
    async (status) => {
      jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick'] });
      const { service, fetch } = setup(() => new Response(KEY, { status }));
      const isBusy = status === 429 || status >= 500;
      for (const calls of [1, isBusy ? 1 : 2]) {
        expect(await service.view(folder)).toEqual({ show: 'google' });
        expect(fetch).toHaveBeenCalledTimes(calls);
      }
      // One line an hour for whoever runs the server, without the key and the folder.
      expect(warn).toHaveBeenCalledTimes(1);
      const line = String(warn.mock.calls[0][0]);
      expect(line).toMatch(
        new RegExp(`^www.googleapis.com answered ${status}`),
      );
      expect(line.includes('check GOOGLE_DRIVE_API_KEY')).toBe(!isBusy);
      expect(line.includes('asked too often')).toBe(status === 403);
      expect(line).not.toMatch(/sEcReT|made-up/);

      fetch.mockClear();
      jest.advanceTimersByTime(MINUTE);
      await service.view(folder);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(HOUR);
      await service.view(folder);
      expect(warn).toHaveBeenCalledTimes(2);
    },
  );

  it('rests when Google cannot be reached or stops halfway, not when one folder gives nonsense', async () => {
    const off = setup(() => Promise.reject(new TypeError('fetch failed')));
    const half = setup(() => {
      const body = new ReadableStream({
        pull: (rest) => rest.error(new TypeError('terminated')),
      });
      return new Response(body);
    });
    const odd = setup(() => new Response('<html>'));
    for (const { service } of [off, half, odd, off, half, odd])
      expect(await service.view(folder)).toEqual({ show: 'google' });
    expect(off.fetch).toHaveBeenCalledTimes(1);
    expect(half.fetch).toHaveBeenCalledTimes(1);
    expect(odd.fetch).toHaveBeenCalledTimes(2);
  });

  it('gives people who look at the same moment one answer, and the next one a new answer', async () => {
    const { service, fetch } = setup((call, { pathname }) =>
      json(pathname.endsWith('/files') ? { files: [picture(call)] } : itself),
    );
    const look = () => service.view({ ...folder });
    const together = await Promise.all(Array.from({ length: 20 }, look));
    expect(new Set(together).size).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await look()).not.toEqual(together[0]);
    expect(fetch).toHaveBeenCalledTimes(4);
    // With another key it is another question.
    await Promise.all([look(), service.view({ ...folder, resourceKey: 'k' })]);
    expect(fetch).toHaveBeenCalledTimes(8);
  });

  it('waits 3 seconds for one answer and 5 for all of them', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    const { service, fetch } = setup(() => json(itself));
    fetch.mockImplementation((_url, init) => silence(init));
    const start = performance.now();
    expect(await service.view(folder)).toEqual({ show: 'google' });
    expect(performance.now() - start).toBeGreaterThan(2_900);
    expect(performance.now() - start).toBeLessThan(4_500);
    expect(timeout.mock.calls.flat().sort()).toEqual([3_000, 5_000]);
    // For the next minute nobody waits at all.
    expect(await service.view(folder)).toEqual({ show: 'google' });
    expect(fetch).toHaveBeenCalledTimes(1);
    timeout.mockRestore();
  });

  it('shows what is there after 5 seconds', async () => {
    const { service, fetch } = setup(() => json(itself));
    const after = (ms: number, body: unknown, init?: RequestInit) =>
      Promise.race([
        new Promise<Response>((done) =>
          setTimeout(() => done(json(body)), ms).unref(),
        ),
        silence(init),
      ]);
    fetch.mockImplementation((_url, init) => {
      const call = fetch.mock.calls.length;
      if (call === 1) return after(1_900, itself, init);
      const body = { files: [picture(call)], nextPageToken: 'next' };
      return after(call === 2 ? 1_900 : 2_900, body, init);
    });
    const start = performance.now();
    const { files, more } = await pictures(service.view(folder));
    expect([files.length, more]).toEqual([1, true]);
    expect(performance.now() - start).toBeLessThan(6_400);
  }, 10_000);
});
