import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { AppError, fieldError, validation } from '../../common/app-error';
import { LIMITS } from '../../contracts/api';
import type { TrackDto } from '../../contracts/api';
import { cleanVideoTitle, parseRecording } from '../../contracts/links';
import type { Recording, RecordingProvider } from '../../contracts/links';
import { DAY, HOUR, normalizeText } from '../../contracts/logic';
import { because, why } from '../../contracts/problems';
import { OutboundClient, OutboundError, outsideText } from './outbound.client';
import { TtlCache } from './ttl-cache';

/** The only addresses a pasted link can make the server call. */
const OEMBED: Record<RecordingProvider, string> = {
  youtube: 'https://www.youtube.com/oembed',
  soundcloud: 'https://soundcloud.com/oembed',
  spotify: 'https://open.spotify.com/oembed',
};

/** "No such recording, or not a public one", as opposed to a service in trouble. */
const NOT_PUBLIC = [400, 401, 403, 404];

/** Spotify names no artist. */
const oembedSchema = z.object({
  title: outsideText,
  author_name: outsideText.default(''),
});

type SongName = Pick<TrackDto, 'title' | 'artist'>;

/** Turns a pasted recording link into a title and an artist. */
@Injectable()
export class LinksService {
  private readonly log = new Logger(LinksService.name);
  /** null = nothing public behind the link. */
  private readonly cache = new TtlCache<SongName | null>(500);

  constructor(private readonly outbound: OutboundClient) {}

  async lookup(url: string): Promise<TrackDto> {
    const recording = parseRecording(url);
    if (!recording) {
      throw unreadable(why('link/other-site'));
    }
    const name = await this.nameOf(recording);
    if (!name) {
      throw unreadable(why('link/not-public'));
    }
    return { ...name, durationSec: null, recordingUrl: url };
  }

  private async nameOf(recording: Recording): Promise<SongName | null> {
    const page = pageOf(recording);
    const cached = this.cache.get(page);
    if (cached !== undefined) return cached;

    const url = new URL(OEMBED[recording.provider]);
    url.search = new URLSearchParams({ format: 'json', url: page }).toString();
    try {
      const answer = await this.outbound.getJson(url, oembedSchema);
      const name = songNameOf(answer.title, answer.author_name);
      this.cache.set(page, name, 7 * DAY);
      return name;
    } catch (err) {
      if (!(err instanceof OutboundError)) throw err;
      if (err.status && NOT_PUBLIC.includes(err.status)) {
        this.cache.set(page, null, HOUR);
        return null;
      }
      this.log.warn(err.message);
      throw new AppError(503, 'unavailable', because('link/site-silent'));
    }
  }
}

const unreadable = (message: string) =>
  validation([fieldError('query.url', message)]);

/** The page of a recording, rebuilt from its parsed id. */
function pageOf({ provider, ref }: Recording): string {
  if (provider === 'youtube') return `https://www.youtube.com/watch?v=${ref}`;
  if (provider === 'spotify') return `https://open.spotify.com/track/${ref}`;
  return ref;
}

/**
 * "Nàng Thơ | Hoàng Dũng | Official MV" on the channel "Hoàng Dũng" → "Nàng Thơ" by "Hoàng Dũng".
 * When a title has several parts and none names the channel, the channel is a label or a fan: no artist
 * is better than a wrong one.
 */
export function songNameOf(rawTitle: string, channel: string): SongName {
  const name = channel.replace(/( - Topic|\s+Official|VEVO)$/i, '').trim();
  // SoundCloud adds the account to every title.
  const suffix = ` by ${channel}`;
  const title = rawTitle.endsWith(suffix)
    ? rawTitle.slice(0, -suffix.length)
    : rawTitle;

  const parts = title
    .split(/\s*[|｜]\s*|\s+[-–—/]\s+/)
    .map(cleanVideoTitle)
    .filter(Boolean);
  // Either may be the longer one: "Đen" on "Đen Vâu Official", "Soobin Hoàng Sơn" on "SOOBIN Official".
  const channelWords = ` ${normalizeText(name)} `;
  const others = parts.filter((part) => {
    const words = ` ${normalizeText(part)} `;
    return !words.includes(channelWords) && !channelWords.includes(words);
  });
  const channelIsArtist = parts.length < 2 || others.length < parts.length;
  return {
    title: (others.join(' ') || parts.join(' ') || rawTitle).slice(
      0,
      LIMITS.titleMax,
    ),
    artist: channelIsArtist ? name.slice(0, LIMITS.titleMax) : '',
  };
}
