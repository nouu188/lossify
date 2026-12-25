import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { readNewClub, startClub } from '../../common/new-club';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';

/**
 * The first club of a server that has no command line for `yarn club:create`: FIRST_CLUB_NAME and FIRST_ADMIN_EMAIL. Nobody gets
 * in by it, the person has to sign in with Google. Once there is any club, both settings do nothing.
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
    const { online, workspace } = this.prisma;
    const there = await (online?.count('Workspace') ?? workspace.count());
    if (there > 0) return;
    try {
      const isNew = await this.prisma.$transaction(async (tx) => {
        if ((await tx.workspace.count()) > 0) return false;
        await startClub(tx, club);
        return true;
      });
      if (isNew)
        this.log.log(
          'Made the first club. Its admin signs in with Google, with FIRST_ADMIN_EMAIL.',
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
