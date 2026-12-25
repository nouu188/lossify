import { Logger } from '@nestjs/common';
import { DAY, HOUR } from '../../contracts/logic';
import { LinksService, songNameOf } from './links.service';
import { OutboundClient } from './outbound.client';

describe('songNameOf', () => {
  it.each([
    // [title, channel, song title, artist]
    ['Phố Không Em', 'Thái Đinh - Topic', 'Phố Không Em', 'Thái Đinh'],
    [
      'Nàng Thơ | Hoàng Dũng | Official MV',
      'Hoàng Dũng',
      'Nàng Thơ',
      'Hoàng Dũng',
    ],
    ['LẠ LÙNG / Vũ. (Original)', 'Vũ Official', 'LẠ LÙNG', 'Vũ'],
    [
      'SƠN TÙNG M-TP | ĐỪNG LÀM TRÁI TIM ANH ĐAU | OFFICIAL MUSIC VIDEO',
      'Sơn Tùng M-TP Official',
      'ĐỪNG LÀM TRÁI TIM ANH ĐAU',
      'Sơn Tùng M-TP',
    ],
    // The channel can be longer than the name in the title.
    [
      'Đen - Mang Tiền Về Cho Mẹ ft. Nguyên Thảo (M/V)',
      'Đen Vâu Official',
      'Mang Tiền Về Cho Mẹ ft. Nguyên Thảo',
      'Đen Vâu',
    ],
    ['Flickermood by Forss', 'Forss', 'Flickermood', 'Forss'],
    // A label's channel is not the artist.
    [
      'FBBOIZ - Để Em Rời Xa (Official Music Video)',
      'BroZone Label',
      'FBBOIZ Để Em Rời Xa',
      '',
    ],
    ['Never Gonna Give You Up', '', 'Never Gonna Give You Up', ''],
    ['Official Video', 'Vũ', 'Official Video', 'Vũ'],
  ])('%s (%s)', (raw, channel, title, artist) => {
    expect(songNameOf(raw, channel)).toEqual({ title, artist });
  });
});

describe('LinksService', () => {
  let answer: () => Response;
  const fetch = jest.fn<Promise<Response>, [URL]>(() =>
    Promise.resolve(answer()),
  );
  let links: LinksService;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    fetch.mockClear();
    answer = () =>
      Response.json({ title: 'Nàng Thơ', author_name: 'Hoàng Dũng - Topic' });
    links = new LinksService(
      new OutboundClient(fetch as unknown as typeof globalThis.fetch),
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each([
    [
      'https://youtu.be/z-DwGSgez08?si=tracking&t=90',
      'https://www.youtube.com/oembed',
      'https://www.youtube.com/watch?v=z-DwGSgez08',
    ],
    [
      'https://m.soundcloud.com/ngot/em-dao-nay?in=somewhere',
      'https://soundcloud.com/oembed',
      'https://soundcloud.com/ngot/em-dao-nay',
    ],
    [
      'https://open.spotify.com/intl-vi/track/4uLU6hMCjMI75M1A2tKUQC?si=x',
      'https://open.spotify.com/oembed',
      'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC',
    ],
  ])('reads %s from its own service', async (pasted, endpoint, page) => {
    await expect(links.lookup(pasted)).resolves.toEqual({
      title: 'Nàng Thơ',
      artist: 'Hoàng Dũng',
      durationSec: null,
      recordingUrl: pasted,
    });
    const url = fetch.mock.calls[0][0];
    expect(url.origin + url.pathname).toBe(endpoint);
    expect(url.searchParams.get('url')).toBe(page);
  });

  it.each([
    'http://127.0.0.1:3000/api/health',
    'http://169.254.169.254/latest/meta-data',
    'https://youtube.com.evil.test/watch?v=z-DwGSgez08',
    'https://www.youtube.com@evil.test/watch?v=z-DwGSgez08',
    'https://vimeo.com/76979871',
    'https://www.youtube.com/@VuOfficial',
  ])('never calls anything for %s', async (pasted) => {
    await expect(links.lookup(pasted)).rejects.toMatchObject({
      status: 422,
      code: 'validation/failed',
      extras: { errors: [{ path: 'query.url' }] },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('remembers a recording for 7 days, whichever way its link was written', async () => {
    await links.lookup('https://youtu.be/z-DwGSgez08');
    jest.advanceTimersByTime(7 * DAY - 1);
    const again = await links.lookup(
      'https://www.youtube.com/watch?v=z-DwGSgez08',
    );
    expect(again.recordingUrl).toBe(
      'https://www.youtube.com/watch?v=z-DwGSgez08',
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    await links.lookup('https://youtu.be/z-DwGSgez08');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('reads only the first 300 characters of what a site sends', async () => {
    answer = () =>
      Response.json({ title: `Nàng Thơ${' '.repeat(300)}| Far away` });
    await expect(
      links.lookup('https://youtu.be/z-DwGSgez08'),
    ).resolves.toMatchObject({ title: 'Nàng Thơ' });
  });

  it('says so when nothing public is there, and asks again after an hour', async () => {
    answer = () => new Response('Bad Request', { status: 400 });
    const lookup = () => links.lookup('https://youtu.be/xxxxxxxxxxx');
    await expect(lookup()).rejects.toMatchObject({ status: 422 });
    await expect(lookup()).rejects.toMatchObject({ status: 422 });
    expect(fetch).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(HOUR);
    await expect(lookup()).rejects.toMatchObject({ status: 422 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('answers 503 while the service is in trouble and does not remember that', async () => {
    const lookup = () => links.lookup('https://youtu.be/z-DwGSgez08');
    answer = () => new Response('busy', { status: 429 });
    await expect(lookup()).rejects.toMatchObject({
      status: 503,
      code: 'unavailable',
    });
    answer = () => Response.json({ title: 'Nàng Thơ', author_name: '' });
    await expect(lookup()).resolves.toMatchObject({ title: 'Nàng Thơ' });
  });
});
