import { Controller, Get, HttpCode, Patch, Post, Put } from '@nestjs/common';
import { CurrentViewer, Ctx } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import {
  addGearSchema,
  changeGearSchema,
  gearAnswerSchema,
  gearPeopleSchema,
  gearTimeSchema,
  undoSchema,
} from '../../contracts/api';
import type {
  AddGearInput,
  ChangeGearInput,
  GearAnswerInput,
  GearDto,
  GearPeopleInput,
  GearTimeInput,
  GearWriteResultDto,
  UndoInput,
} from '../../contracts/api';
import { GearService } from './gear.service';

/** A thing is named in the body: an instrument of the setlist has no id until somebody decides, and a name can hold a slash. */
@Controller('spaces/:spaceId/gear')
export class GearController {
  constructor(private readonly gear: GearService) {}

  @Get()
  list(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<GearDto> {
    return this.gear.list(viewer.userId, spaceId);
  }

  @Post()
  @HttpCode(201)
  add(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(addGearSchema) body: AddGearInput,
  ): Promise<GearWriteResultDto> {
    return this.gear.add(ctx, spaceId, body);
  }

  @Patch()
  setTime(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(gearTimeSchema) body: GearTimeInput,
  ): Promise<GearWriteResultDto> {
    return this.gear.setTime(ctx, spaceId, body);
  }

  @Patch('thing')
  change(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(changeGearSchema) body: ChangeGearInput,
  ): Promise<GearWriteResultDto> {
    return this.gear.change(ctx, spaceId, body);
  }

  @Put('people')
  choose(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(gearPeopleSchema) body: GearPeopleInput,
  ): Promise<GearWriteResultDto> {
    return this.gear.choose(ctx, spaceId, body);
  }

  @Put('me')
  answer(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(gearAnswerSchema) body: GearAnswerInput,
  ): Promise<GearWriteResultDto> {
    return this.gear.answer(ctx, spaceId, body);
  }

  @Put('answers/:memberId')
  writeDown(
    @IdParam('spaceId') spaceId: string,
    @IdParam('memberId') memberId: string,
    @Ctx() ctx: RequestContext,
    @Body$(gearAnswerSchema) body: GearAnswerInput,
  ): Promise<GearWriteResultDto> {
    return this.gear.writeDown(ctx, spaceId, memberId, body);
  }

  @Post('undo')
  @HttpCode(200)
  undo(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(undoSchema) body: UndoInput,
  ): Promise<GearWriteResultDto> {
    return this.gear.undoChange(ctx, spaceId, body);
  }
}
