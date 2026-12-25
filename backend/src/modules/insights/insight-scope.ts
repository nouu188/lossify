import { notOver } from '../../common/access.service';
import type { InsightAccess } from '../../common/access.service';
import type { InsightScope } from '../../contracts/api';
import type { Prisma } from '../../generated/prisma/client';

/** Every query of this module starts from these two filters, so nothing outside the caller's shows can be counted. */
export interface Visible {
  scope: InsightScope;
  shows: Prisma.SpaceWhereInput;
  /** Everybody in the club, or everybody in the shows. */
  people: Prisma.MemberWhereInput;
  /** Whose free time counts: not that of people in shows that are over (AccessService.planner). */
  peopleToPlan: Prisma.MemberWhereInput;
}

export function visibleTo({ workspace, spaceIds }: InsightAccess): Visible {
  const workspaceId = workspace.id;
  if (!spaceIds) {
    const all = { workspaceId };
    return { scope: 'club', shows: all, people: all, peopleToPlan: all };
  }
  const shows = { workspaceId, id: { in: spaceIds } };
  return {
    scope: 'shows',
    shows,
    people: { workspaceId, spaces: { some: { space: shows } } },
    peopleToPlan: {
      workspaceId,
      spaces: { some: { space: { ...shows, ...notOver() } } },
    },
  };
}
