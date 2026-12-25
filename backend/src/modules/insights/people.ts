import { parseStringArray } from '../../common/json-columns';
import { memberName } from '../../common/mappers';
import type { Db } from '../../database/prisma.service';
import type { Visible } from './insight-scope';

export interface Person {
  memberId: string;
  name: string;
  avatarUrl: string | null;
  capabilities: string[];
  /** null = added by email, never signed in. */
  joinedAt: Date | null;
}

/** As they are called in the app. Email addresses stay here. */
export async function loadPeople(db: Db, visible: Visible): Promise<Person[]> {
  const rows = await db.member.findMany({
    where: visible.people,
    select: {
      id: true,
      email: true,
      capabilities: true,
      joinedAt: true,
      createdAt: true,
      user: { select: { name: true, avatarUrl: true } },
    },
  });
  return rows.map((m) => ({
    memberId: m.id,
    name: memberName(m),
    avatarUrl: m.user?.avatarUrl ?? null,
    capabilities: parseStringArray(m.capabilities),
    joinedAt: m.user && (m.joinedAt ?? m.createdAt),
  }));
}
