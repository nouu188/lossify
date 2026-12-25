import { Controller, Get } from '@nestjs/common';
import { AppError } from '../../common/app-error';
import { Public } from '../../common/request-context';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';

@Controller('health')
export class SystemController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Takes the write lock and commits, because a database that can only be read still answers SELECT 1. For one online this only
   * says that the server runs: whoever asks every few seconds must not take it over, nor make the server start again when the
   * database is away.
   */
  @Get()
  @Public()
  async health(): Promise<{ status: 'ok'; db: 'ok' }> {
    if (this.prisma.online) return { status: 'ok', db: 'ok' };
    try {
      await this.prisma.$transaction(
        (tx) => tx.$executeRaw`UPDATE "Workspace" SET "id" = "id" WHERE false`,
      );
    } catch {
      throw new AppError(503, 'unavailable', because('database-down'));
    }
    return { status: 'ok', db: 'ok' };
  }
}
