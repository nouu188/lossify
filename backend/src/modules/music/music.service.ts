import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import type { WorkspaceAccess } from '../../common/access.service';
import type {
  ClubTrackDto,
  Meter,
  SongSearchDto,
  SongSearchQuery,
  TrackDto,
} from '../../contracts/api';
import { PrismaService } from '../../database/prisma.service';
import { CatalogService } from './catalog.service';
import { LinksService } from './links.service';
import { songsMatching } from './song-filter';

const CLUB_RESULTS = 5;
/** The same song can be in several shows, so a few more are read than shown. */
const CLUB_CANDIDATES = 50;

/** Finding a song to add: what the club played before, the public catalogue, or a pasted link. */
@Injectable()
export class MusicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly catalog: CatalogService,
    private readonly links: LinksService,
  ) {}

  async search(
    userId: string,
    workspaceId: string,
    { q, scope }: SongSearchQuery,
  ): Promise<SongSearchDto> {
    const access = await this.access.workspace(userId, workspaceId);
    const [club, catalog] = await Promise.all([
      this.clubSongs(access, q),
      scope === 'club' ? [] : this.catalog.search(q, userId),
    ]);
    return { club, catalog: catalog ?? [], catalogAvailable: catalog !== null };
  }

  async lookup(
    userId: string,
    workspaceId: string,
    url: string,
  ): Promise<TrackDto> {
    await this.access.workspace(userId, workspaceId);
    return this.links.lookup(url);
  }

  /** Matching songs of shows the caller can see, each once. */
  private async clubSongs(
    { workspace, member, isAdmin }: WorkspaceAccess,
    q: string,
  ): Promise<ClubTrackDto[]> {
    const rows = await this.prisma.spaceSong.findMany({
      where: {
        space: {
          workspaceId: workspace.id,
          ...(isAdmin ? {} : { members: { some: { memberId: member.id } } }),
        },
        ...songsMatching(q),
      },
      include: { space: { select: { name: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: CLUB_CANDIDATES,
    });
    const newest = new Map<string, (typeof rows)[number]>();
    for (const song of rows)
      if (!newest.has(song.dedupeKey)) newest.set(song.dedupeKey, song);
    return [...newest.values()].slice(0, CLUB_RESULTS).map((song) => ({
      songId: song.id,
      spaceId: song.spaceId,
      spaceName: song.space.name,
      title: song.title,
      artist: song.artist,
      durationSec: song.durationSec,
      recordingUrl: song.recordingUrl,
      recordingTone: song.recordingTone,
      tone: song.tone,
      toneChange: song.toneChange,
      tempo: song.tempo,
      meter: song.meter as Meter | null,
      chartUrl: song.chartUrl,
    }));
  }
}
