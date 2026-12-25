import { Controller, Get, HttpCode, Patch } from '@nestjs/common';
import { CurrentViewer } from '../../common/request-context';
import type { Viewer } from '../../common/request-context';
import { Body$ } from '../../common/zod.pipe';
import { updateMeSchema } from '../../contracts/api';
import type { MeDto, UpdateMeInput } from '../../contracts/api';
import { AuthService } from './auth.service';

@Controller('me')
export class MeController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  me(@CurrentViewer() viewer: Viewer): Promise<MeDto> {
    return this.auth.me(viewer.userId);
  }

  @Patch()
  @HttpCode(204)
  update(
    @CurrentViewer() viewer: Viewer,
    @Body$(updateMeSchema) input: UpdateMeInput,
  ): Promise<void> {
    return this.auth.update(viewer.userId, input);
  }
}
