import { Logger } from '@nestjs/common';
import { DAY, HOUR } from '../../contracts/logic';
import { CatalogService } from './catalog.service';
import { OutboundClient } from './outbound.client';

describe('CatalogService', () => {
  let answer: () => Response;
  const fetch = jest.fn<Promise<Response>, [URL]>(() =>
    Promise.resolve(answer()),
  );
  let catalog: CatalogService;
  const search = (q: string, userId = 'linh') => catalog.search(q, userId);

  const songs = (
    ...rows: [title: string, artist: string, ms?: number][]
  ): Response =>
    Response.json({
      resultCount: rows.length,
      results: rows.map(([trackName, artistName, trackTimeMillis]) => ({
        kind: 'song',
        trackName,
        artistName,
        trackTimeMillis,
      })),
    });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    fetch.mockClear();
    answer = () => songs(['Lạ Lùng', 'Vũ.', 261_617]);
    catalog = new CatalogService(
      new OutboundClient(fetch as unknown as typeof globalThis.fetch),
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('asks the Vietnamese store and maps the answer', async () => {
    await expect(search('Lạ  Lùng')).resolves.toEqual([
      {
        title: 'Lạ Lùng',
        artist: 'Vũ.',
        durationSec: 262,
        recordingUrl: null,
      },
    ]);
    const url = fetch.mock.calls[0][0];
    expect(url.origin + url.pathname).toBe('https://itunes.apple.com/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      term: 'lạ lùng',
      media: 'music',
      entity: 'song',
      country: 'VN',
      limit: '8',
    });
  });

  it('folds the same song together and drops lengths a song cannot have', async () => {
    answer = () =>
      songs(
        ['Bước Qua Nhau', 'Vũ.', 257_500],
        ['BƯỚC QUA NHAU', 'Vũ', 258_000],
        ['Một Vạn Năm', 'Vũ.', 3 * HOUR],
        ['Không Rõ', 'Vũ.'],
      );
    const found = await search('vũ');
    expect(found?.map((t) => [t.title, t.durationSec])).toEqual([
      ['Bước Qua Nhau', 258],
      ['Một Vạn Năm', null],
      ['Không Rõ', null],
    ]);
  });

  it('remembers results for a day and empty results for an hour', async () => {
    await search('Lạ Lùng');
    jest.advanceTimersByTime(DAY - 1);
    await search('lạ lùng');
    expect(fetch).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    await search('lạ lùng');
    expect(fetch).toHaveBeenCalledTimes(2);

    answer = () => songs();
    await expect(search('xyz')).resolves.toEqual([]);
    await search('xyz');
    expect(fetch).toHaveBeenCalledTimes(3);
    jest.advanceTimersByTime(HOUR);
    await search('xyz');
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('answers null when the catalogue fails, and tries again next time', async () => {
    answer = () => new Response('Forbidden', { status: 403 });
    await expect(search('vũ')).resolves.toBeNull();
    answer = () => songs(['Lạ Lùng', 'Vũ.']);
    await expect(search('vũ')).resolves.toHaveLength(1);
  });

  it('makes at most 15 calls a minute and still serves what it remembers', async () => {
    for (let i = 0; i < 15; i++) await search(`song ${i}`, `person ${i % 3}`);
    await expect(search('one more', 'minh')).resolves.toBeNull();
    await expect(search('song 3', 'minh')).resolves.toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(15);

    jest.advanceTimersByTime(60_000);
    await expect(search('one more', 'minh')).resolves.toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(16);
  });

  it('leaves half of the calls to others, and counts no remembered answer', async () => {
    for (let i = 0; i < 20; i++) await search(`song ${i % 7}`);
    await expect(search('one more')).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(7);
    await expect(search('one more', 'minh')).resolves.toHaveLength(1);

    jest.advanceTimersByTime(60_000);
    await expect(search('and another')).resolves.toHaveLength(1);
  });
});
