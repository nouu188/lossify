import {
  DEFAULT_TIMEZONE,
  addMembersByEmailSchema,
  updateWorkspaceSchema,
} from '../contracts/api';
import { DEFAULT_LANGUAGE } from '../contracts/language';
import type { PrismaClient } from '../generated/prisma/client';
import { englishOf } from './app-error';
import { textsFor } from './texts';

export interface NewClub {
  name: string;
  /** Of its admin. */
  email: string;
}

/** As the app itself reads a name and an address. Fails with a sentence that does not repeat either. */
export function readNewClub(name: string, email: string): NewClub {
  const club = updateWorkspaceSchema.safeParse({ name });
  const admin = addMembersByEmailSchema.safeParse({ emails: [email] });
  const problem = club.error?.issues[0] ?? admin.error?.issues[0];
  if (problem) throw new Error(`${englishOf(problem.message)}.`);
  return {
    name: club.data?.name as string,
    email: admin.data?.emails[0] as string,
  };
}

/**
 * Starts a club for somebody else: its parts, its time zone and one admin, who signs in with Google and accepts the invitation.
 * There is no invite link until that admin makes one. The club may use Lossify AI, if the server has a key.
 */
export async function startClub(
  db: Pick<PrismaClient, 'workspace'>,
  { name, email }: NewClub,
): Promise<void> {
  await db.workspace.create({
    data: {
      name,
      timezone: DEFAULT_TIMEZONE,
      // Its admin has not chosen a language yet.
      parts: textsFor(DEFAULT_LANGUAGE).firstParts,
      aiAllowed: true,
      members: { create: { email, role: 'admin', capabilities: [] } },
    },
  });
}
