import { randomUUID } from 'node:crypto';
import { DEFAULT_PARTS } from '../../src/contracts/api';
import type { Role } from '../../src/contracts/api';
import type { PrismaService } from '../../src/database/prisma.service';
import type {
  Member,
  Space,
  User,
  Workspace,
} from '../../src/generated/prisma/client';

export async function createClub(
  prisma: PrismaService,
  name = 'Test Club',
): Promise<Workspace> {
  return prisma.workspace.create({
    data: { name, parts: [...DEFAULT_PARTS.en] },
  });
}

/** Creates a signed-in-able User (email as dev login would) and an active Member row linked to it. */
export async function addPerson(
  prisma: PrismaService,
  workspaceId: string,
  opts: { email: string; name?: string; role?: Role; capabilities?: string[] },
): Promise<{ user: User; member: Member }> {
  const email = opts.email.toLowerCase();
  const user = await prisma.user.create({
    data: { email, name: opts.name ?? email.split('@')[0] },
  });
  const member = await prisma.member.create({
    data: {
      workspaceId,
      userId: user.id,
      email,
      role: opts.role ?? 'member',
      capabilities: opts.capabilities ?? [],
      joinedAt: new Date(),
    },
  });
  return { user, member };
}

/** `admins` and `members` are Member ids. Admins get SpaceMember.role "admin". */
export async function createShow(
  prisma: PrismaService,
  workspaceId: string,
  opts: {
    name?: string;
    eventAt?: Date;
    admins?: string[];
    members?: string[];
  } = {},
): Promise<Space> {
  const admins = opts.admins ?? [];
  const members = (opts.members ?? []).filter((id) => !admins.includes(id));
  return prisma.space.create({
    data: {
      workspaceId,
      name: opts.name ?? `Show ${randomUUID().slice(0, 8)}`,
      eventAt: opts.eventAt ?? new Date(Date.now() + 7 * 86_400_000),
      lineup: [{ id: randomUUID(), name: 'Main set', songIds: [] }],
      members: {
        create: [
          ...admins.map((memberId) => ({ memberId, role: 'admin' })),
          ...members.map((memberId) => ({ memberId, role: 'member' })),
        ],
      },
    },
  });
}
