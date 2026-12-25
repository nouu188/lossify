import type { Member } from '../../src/generated/prisma/client';
import type { TimeRangeDto } from '../../src/contracts/api';
import type { http } from './http';

export const freeTimePath = (
  member: Pick<Member, 'id' | 'workspaceId'>,
): string =>
  `/api/workspaces/${member.workspaceId}/members/${member.id}/availability`;

/** Marks free time and takes it away, in one request. `path`: whose, see freeTimePath. */
export const changeFreeTime = (
  by: ReturnType<typeof http>,
  path: string,
  { add = [], remove = [] }: { add?: TimeRangeDto[]; remove?: TimeRangeDto[] },
) => by.post(`${path}/changes`, { add, remove });
