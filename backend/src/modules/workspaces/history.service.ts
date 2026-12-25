import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import { parseChanges } from '../../common/json-columns';
import { CLUB_EVENT_GROUPS, HISTORY } from '../../contracts/api';
import type {
  ClubEventDto,
  ClubEventKind,
  ClubHistoryDto,
  HistoryQuery,
} from '../../contracts/api';
import { PrismaService } from '../../database/prisma.service';
import type { ClubEvent } from '../../generated/prisma/client';

/** Entries whose subject is a person, so that the show has to be named as well. */
const NEEDS_SHOW_NAME: readonly string[] = [
  'show-admin-added',
  'show-admin-removed',
] satisfies ClubEventKind[];

/** Reads what recordEvent (common/club-history.ts) wrote. Nothing here changes or deletes an entry. */
@Injectable()
export class HistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  /** Club admins only. Newest first, one page at a time. */
  async list(
    userId: string,
    workspaceId: string,
    query: HistoryQuery,
  ): Promise<ClubHistoryDto> {
    await this.access.workspaceAdmin(userId, workspaceId);
    const last = query.before
      ? await this.prisma.clubEvent.findFirst({
          where: { id: query.before, workspaceId },
        })
      : null;
    // The oldest entries are deleted first, so nothing is left after one that is gone.
    if (query.before && !last) return { events: [], next: null };

    const kinds = query.group && [...CLUB_EVENT_GROUPS[query.group]];
    const rows = await this.prisma.clubEvent.findMany({
      where: {
        workspaceId,
        ...(kinds && { kind: { in: kinds } }),
        // One change can write two entries at the same moment. The id decides which one comes first.
        ...(last && {
          OR: [
            { createdAt: { lt: last.createdAt } },
            { createdAt: last.createdAt, id: { lt: last.id } },
          ],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: HISTORY.perPage + 1,
    });
    const page = rows.slice(0, HISTORY.perPage);
    return {
      events: await this.toDtos(page, workspaceId, userId),
      next: rows.length > page.length ? page[page.length - 1].id : null,
    };
  }

  private async toDtos(
    rows: ClubEvent[],
    workspaceId: string,
    userId: string,
  ): Promise<ClubEventDto[]> {
    const spaceIds = [...new Set(rows.flatMap((r) => r.spaceId ?? []))];
    const spaces = await this.prisma.space.findMany({
      where: { id: { in: spaceIds } },
      select: { id: true, name: true },
    });
    const nameNow = new Map(spaces.map((s) => [s.id, s.name]));
    const gone = spaceIds.filter((id) => !nameNow.has(id));
    const deleted =
      gone.length === 0
        ? []
        : await this.prisma.clubEvent.findMany({
            where: {
              // Also keeps the search inside this club's part of the index.
              workspaceId,
              kind: 'show-deleted' satisfies ClubEventKind,
              spaceId: { in: gone },
            },
            select: { spaceId: true, subject: true },
          });
    const lastName = new Map(deleted.map((e) => [e.spaceId, e.subject]));

    return rows.map((row) => {
      const exists = row.spaceId !== null && nameNow.has(row.spaceId);
      return {
        id: row.id,
        at: row.createdAt.toISOString(),
        kind: row.kind as ClubEventKind,
        actorName: row.actorName,
        actorIsYou: row.actorId === userId,
        subject: row.subject,
        spaceId: exists ? row.spaceId : null,
        showName:
          row.spaceId && NEEDS_SHOW_NAME.includes(row.kind)
            ? (nameNow.get(row.spaceId) ?? lastName.get(row.spaceId) ?? null)
            : null,
        changes: parseChanges(row.changes),
        count: row.count,
        via: row.via as ClubEventDto['via'],
      };
    });
  }
}
