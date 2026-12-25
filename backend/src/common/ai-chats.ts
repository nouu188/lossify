import type { Db } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';

/** No prompt has this version, so a chat marked with it is never continued. */
export const CHAT_ENDED = 0;

/**
 * Call in the transaction that takes a right away from these people: a lower role, a show they are no longer in. Going on
 * with a chat sends everything again that was read for it. The chat stays readable, and the next question starts a new one.
 * A written query, because Prisma would also set `updatedAt`: that decides which chat is the last one and when it is deleted.
 */
export async function endAiChats(db: Db, memberIds: string[]): Promise<void> {
  if (memberIds.length === 0) return;
  await db.$executeRaw`UPDATE "AiConversation" SET "promptVersion" = ${CHAT_ENDED} WHERE "memberId" IN (${Prisma.join(memberIds)})`;
}
