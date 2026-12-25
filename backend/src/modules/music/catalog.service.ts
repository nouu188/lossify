import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { LIMITS } from '../../contracts/api';
import type { TrackDto } from '../../contracts/api';
import { DAY, HOUR, MINUTE, songDedupeKey } from '../../contracts/logic';
import { OutboundClient, OutboundError, outsideText } from './outbound.client';
import { TtlCache } from './ttl-cache';

/** Apple allows about 20 calls a minute from one address. */
const CALLS_PER_MINUTE = 15;
/** Nobody can use up the search for the rest of the club. */
const CALLS_PER_PERSON = Math.floor(CALLS_PER_MINUTE / 2);
const RESULTS = 8;

const answerSchema = z.object({
  results: z.array(
    z.object({
      trackName: outsideText,
      artistName: outsideText,
      trackTimeMillis: z.number().optional(),
    }),
  ),
});

/** Songs in the public iTunes catalogue, Vietnamese store. No key, no account. */
@Injectable()
export class CatalogService {
  private readonly log = new Logger(CatalogService.name);
  private readonly cache = new TtlCache<TrackDto[]>(500);
  private calls: { at: number; userId: string }[] = [];

  constructor(private readonly outbound: OutboundClient) {}

  /** null when the catalogue does not answer or this minute's calls are used up. */
  async search(q: string, userId: string): Promise<TrackDto[] | null> {
    const term = q.normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
    const cached = this.cache.get(term);
    if (cached) return cached;
    if (!this.mayCall(userId)) return null;

    const url = new URL('https://itunes.apple.com/search');
    url.search = new URLSearchParams({
      term,
      media: 'music',
      entity: 'song',
      country: 'VN',
      limit: String(RESULTS),
    }).toString();
    try {
      const { results } = await this.outbound.getJson(url, answerSchema);
      const tracks = new Map<string, TrackDto>();
      for (const result of results) {
        const track: TrackDto = {
          title: result.trackName.slice(0, LIMITS.titleMax),
          artist: result.artistName.slice(0, LIMITS.titleMax),
          durationSec: toSeconds(result.trackTimeMillis),
          recordingUrl: null,
        };
        const key = songDedupeKey(track.title, track.artist);
        if (!tracks.has(key)) tracks.set(key, track);
      }
      const found = [...tracks.values()];
      this.cache.set(term, found, found.length > 0 ? DAY : HOUR);
      return found;
    } catch (err) {
      if (!(err instanceof OutboundError)) throw err;
      this.log.warn(err.message);
      return null;
    }
  }

  private mayCall(userId: string): boolean {
    const now = Date.now();
    this.calls = this.calls.filter(({ at }) => at > now - MINUTE);
    const own = this.calls.filter((call) => call.userId === userId).length;
    if (this.calls.length >= CALLS_PER_MINUTE || own >= CALLS_PER_PERSON)
      return false;
    this.calls.push({ at: now, userId });
    return true;
  }
}

/** Whole seconds, or null for a length a song in Lossify cannot have. */
function toSeconds(ms = 0): number | null {
  const sec = Math.round(ms / 1000);
  return sec >= 1 && sec <= LIMITS.songMaxSeconds ? sec : null;
}
