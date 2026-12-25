import { Controller, Get } from '@nestjs/common';
import { IdParam } from '../../common/zod.pipe';
import { Ctx } from '../../common/request-context';
import type { RequestContext } from '../../common/request-context';
import type { HomeDto } from '../../contracts/api';
import { HomeService } from './home.service';

@Controller('workspaces/:workspaceId/home')
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get()
  get(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<HomeDto> {
    return this.home.home(ctx.viewer.userId, workspaceId);
  }
}
