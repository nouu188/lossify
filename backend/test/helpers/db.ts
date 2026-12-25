import type { PrismaService } from '../../src/database/prisma.service';

/** Deletes every row, children first. */
export async function resetDb(prisma: PrismaService): Promise<void> {
  await prisma.session.deleteMany();
  await prisma.availabilitySlot.deleteMany();
  await prisma.rehearsal.deleteMany();
  await prisma.spaceSong.deleteMany();
  await prisma.spaceMember.deleteMany();
  await prisma.space.deleteMany();
  await prisma.member.deleteMany();
  await prisma.user.deleteMany();
  await prisma.workspace.deleteMany();
}
