import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { readNewClub, startClub } from '../../common/new-club';
import type { NewClub } from '../../common/new-club';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';

/**
 * The first club of a server that has no command line for `yarn club:create`: FIRST_CLUB_NAME and FIRST_ADMIN_EMAIL. Nobody gets
 * in by it, the person has to sign in with Google. As long as nobody has, a changed setting corrects what the first start has
 * made of it. Afterwards both do nothing.
 */
@Injectable()
export class FirstClubService implements OnApplicationBootstrap {
  private readonly log = new Logger('FirstClub');

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const { FIRST_CLUB_NAME: name, FIRST_ADMIN_EMAIL: email } = this.env;
    if (!name || !email) return;
    // Settings that are wrong stop the start: nobody would ever get in.
    const club = this.read(name, email);
    // Online this looks into the copy: a server that only starts must not take the database over.
    const { online, workspace, member } = this.prisma;
    const clubs = await (online?.count('Workspace') ?? workspace.count());
    const people = await (online?.count('Member') ?? member.count());
    if (clubs > 1 || people > 1) return;
    try {
      const done = await this.prisma.$transaction((tx) => putRight(tx, club));
      if (done)
        this.log.log(
          `${done} the first club. Its admin signs in with Google, with FIRST_ADMIN_EMAIL.`,
        );
    } catch (error) {
      this.log.error(
        `The first club could not be made, the next start tries again: ${(error as Error).message}`,
      );
    }
  }

  private read(name: string, email: string) {
    try {
      return readNewClub(name, email);
    } catch (error) {
      throw new Error(
        `FIRST_CLUB_NAME or FIRST_ADMIN_EMAIL is wrong: ${(error as Error).message}`,
      );
    }
  }
}

/** What it did, or null when there was nothing to do. */
async function putRight(
  tx: Tx,
  { name, email }: NewClub,
): Promise<'Made' | 'Corrected' | null> {
  const clubs = await tx.workspace.findMany({
    select: { id: true, name: true, members: true },
    take: 2,
  });
  if (clubs.length === 0) {
    await startClub(tx, { name, email });
    return 'Made';
  }
  const [club, another] = clubs;
  const [admin, ...others] = club.members;
  const isUntouched =
    !another &&
    others.length === 0 &&
    admin?.role === 'admin' &&
    admin.userId === null &&
    admin.joinedAt === null;
  if (!isUntouched || (club.name === name && admin.email === email))
    return null;
  await tx.member.update({ where: { id: admin.id }, data: { email } });
  await tx.workspace.update({ where: { id: club.id }, data: { name } });
  return 'Corrected';
}
