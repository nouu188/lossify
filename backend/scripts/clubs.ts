import { loadEnv } from '../src/config/env';
import type { Env } from '../src/config/env';
import { cleanName, sameName } from '../src/contracts/logic';
import { clientFor } from '../src/database/client-for';
import { PrismaClient } from '../src/generated/prisma/client';
import { say } from './say';

/**
 * Runs a club:* command on the database of .env. One that is online belongs to this command from its first change to its end:
 * then the server takes it over again by itself and reads it anew.
 */
export function run(
  command: (prisma: PrismaClient, env: Env, args: string[]) => Promise<string>,
): void {
  say(async () => {
    const env = loadEnv();
    const prisma = new PrismaClient(
      clientFor(env, { claims: 'change' }).options,
    );
    try {
      return await command(prisma, env, process.argv.slice(2));
    } finally {
      await prisma.$disconnect();
    }
  });
}

const DETAILS = {
  id: true,
  name: true,
  createdAt: true,
  aiAllowed: true,
  members: { select: { user: { select: { lastLoginAt: true } } } },
  _count: { select: { spaces: true } },
} as const;

/** Oldest first. */
export const listClubs = (prisma: PrismaClient) =>
  prisma.workspace.findMany({ select: DETAILS, orderBy: { createdAt: 'asc' } });
type Club = Awaited<ReturnType<typeof listClubs>>[number];

/** Members type the names of clubs: nothing in them may reach the terminal as a command. */
export const nameOf = (club: { name: string }) => `“${cleanName(club.name)}”`;

const day = (date: Date | null | undefined) =>
  date?.toISOString().slice(0, 10) ?? 'never';
const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** Two lines about a club: which one, and whether anybody uses it. Never who is in it. */
export function aboutClub(club: Club): string {
  const signIns = club.members.flatMap((m) => (m.user ? [m.user] : []));
  const waiting = club.members.length - signIns.length;
  const last = signIns
    .map((user) => user.lastLoginAt)
    .sort((a, b) => Number(a) - Number(b))
    .at(-1);
  const facts = [
    count(signIns.length, 'person', 'people'),
    ...(waiting > 0 ? [`${waiting} invited`] : []),
    count(club._count.spaces, 'show'),
    `started ${day(club.createdAt)}`,
    `last sign-in ${day(last)}`,
    ...(club.aiAllowed ? ['may use the AI'] : []),
  ];
  return `${club.id}  ${nameOf(club)}\n    ${facts.join(', ')}`;
}

/** By id, else by name. Several clubs can have the same name, and one can be called like the id of another. */
export async function findClub(
  prisma: PrismaClient,
  wanted: string,
): Promise<Club> {
  const clubs = await listClubs(prisma);
  const byId = clubs.find((club) => club.id === wanted);
  if (byId) return byId;
  const found = clubs.filter((club) => sameName(club.name, wanted));
  if (found.length === 1) return found[0];
  if (found.length === 0)
    throw new Error(`There is no club called “${wanted}”.`);
  throw new Error(
    [
      `${found.length} clubs are called “${wanted}”. Use the id instead of the name:`,
      ...found.map(aboutClub),
    ].join('\n'),
  );
}
