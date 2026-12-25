import { randomUUID } from 'node:crypto';
import { AI_CONSENT_VERSION } from '../src/contracts/ai';
import { MINUTE } from '../src/contracts/logic';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client';

/** The demo accounts are not among them: they still see how agreeing to the AI works. */
const TRIED_IT = ['m01', 'm03', 'm06', 'm10', 'm13', 'm14', 'm17'];
const FIRST_DAY = 32;

/**
 * The weeks in which the club tried Lossify AI, until the president turned it off again (seed-history.ts).
 * Only what the audit rows keep: how much, never what.
 */
export async function seedAiRuns(
  prisma: PrismaClient,
  workspaceId: string,
  { at, roll }: { at: (days: number, hm: string) => Date; roll: () => number },
): Promise<void> {
  const members = await prisma.member.findMany({
    where: {
      workspaceId,
      email: { in: TRIED_IT.map((key) => `${key}@lossify.local`) },
    },
    orderBy: { email: 'asc' },
  });
  await prisma.aiConsent.createMany({
    data: members.map((m) => ({
      memberId: m.id,
      textVersion: AI_CONSENT_VERSION,
      grantedAt: at(-FIRST_DAY, '08:00'),
    })),
  });

  const runs: Prisma.AiRunCreateManyInput[] = [];
  for (let day = -FIRST_DAY; day < -1; day++) {
    const evening = at(day, '18:00').getTime();
    const messages = Math.floor(roll() * roll() * 12);
    for (let i = 0; i < messages; i++) {
      const member = members[Math.floor(roll() * roll() * members.length)];
      runs.push({
        workspaceId,
        memberId: member.id,
        userId: member.userId,
        messageId: randomUUID(),
        model: 'demo',
        promptVersion: 1,
        consentVersion: AI_CONSENT_VERSION,
        requestIds: [],
        tools: roll() < 0.6 ? ['get_show'] : ['get_show', 'find_times'],
        proposals: [],
        inputTokens: 2000 + Math.floor(roll() * 6000),
        outputTokens: 200 + Math.floor(roll() * 900),
        outcome: roll() < 0.95 ? 'complete' : 'stopped',
        createdAt: new Date(evening + Math.floor(roll() * 240) * MINUTE),
      });
    }
  }
  await prisma.aiRun.createMany({ data: runs });
}
