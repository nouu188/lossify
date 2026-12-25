import { Injectable } from '@nestjs/common';
import { AccessService, mayChooseParts } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import {
  fieldError,
  forbidden,
  notFound,
  validation,
} from '../../common/app-error';
import { endAiChats } from '../../common/ai-chats';
import { recordEvent } from '../../common/club-history';
import {
  lowerInvitationsToShows,
  stripMemberFromSpaces,
} from '../../common/data-cleanup';
import { lockMember, lockSpace } from '../../common/db-locks';
import { loadList, onlyFrom } from '../../common/gear-list';
import { parseParts, parseStringArray } from '../../common/json-columns';
import { memberName, toWriter } from '../../common/mappers';
import type { MemberWithUser } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { logSecurity } from '../../common/security-log';
import type { SecurityEvent } from '../../common/security-log';
import { UndoMemory } from '../../common/undo-memory';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import type { SpaceMember } from '../../generated/prisma/client';
import { calledMemberIds, peopleOnSong } from '../../contracts/logic';
import type {
  AddSpaceMembersInput,
  AddSpaceMembersResultDto,
  MemberImpactDto,
  RemoveSpaceMemberResultDto,
  RestoreSpaceMemberResultDto,
  Role,
  SongPart,
  SpaceMemberDto,
  TakeBackInput,
  TakeBackResultDto,
  UndoInput,
  UpdateSpaceMemberInput,
} from '../../contracts/api';
import { because, why } from '../../contracts/problems';
import { isThere } from '../backstage/backstage-rules';
import { RealtimeHub } from '../realtime/realtime.hub';
import type { PublishInput } from '../realtime/realtime.hub';
import { chosenParts } from '../workspaces/members.service';
import { bringBack, whatIsLost } from './removed-person';

type SpaceMemberRow = SpaceMember & { member: MemberWithUser };

/** Who filled in somebody's parts is for the people who manage the show and for the person. */
export function toSpaceMemberDto(
  { member, role }: SpaceMemberRow,
  viewer: SpaceAccess,
): SpaceMemberDto {
  const seesWho = viewer.canManage || member.id === viewer.member.id;
  return {
    memberId: member.id,
    name: memberName(member),
    avatarUrl: member.user?.avatarUrl ?? null,
    capabilities: parseStringArray(member.capabilities),
    partsBy: seesWho ? toWriter(member.partsById, member.partsByName) : null,
    partsOpen: mayChooseParts(viewer, member),
    role: role as Role,
    isInvited: viewer.canManage && member.userId === null,
  };
}

const SPACE_MEMBER_INCLUDE = { member: { include: { user: true } } } as const;

/**
 * Somebody lost the show: whoever they invited does not run it either once they join. Not when they gave it up themselves,
 * which can be how they hand it over, and not for a club admin, who runs every show. Returns the ids of these people.
 */
async function lowerInvitedBy(
  tx: Tx,
  { space, member }: SpaceAccess,
  person: MemberWithUser,
): Promise<string[]> {
  if (person.id === member.id || person.role === 'admin') return [];
  const lowered = await lowerInvitationsToShows(tx, [person.id], space.id);
  return lowered.map((l) => l.memberId);
}

@Injectable()
export class SpaceMembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  async list(userId: string, spaceId: string): Promise<SpaceMemberDto[]> {
    const access = await this.access.space(userId, spaceId);
    const rows = await this.prisma.spaceMember.findMany({
      where: { spaceId },
      include: SPACE_MEMBER_INCLUDE,
    });
    return rows
      .map((row) => toSpaceMemberDto(row, access))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  /** Each id must be a person of this club (422 otherwise). People already in the show are skipped. */
  async add(
    ctx: RequestContext,
    spaceId: string,
    input: AddSpaceMembersInput,
  ): Promise<AddSpaceMembersResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const wanted = [...new Set(input.memberIds)];
    const toAdd = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const inClub = await tx.member.findMany({
        where: { workspaceId: access.space.workspaceId, id: { in: wanted } },
        select: { id: true },
      });
      const valid = new Set(inClub.map((m) => m.id));
      const errors = input.memberIds.flatMap((id, i) =>
        valid.has(id)
          ? []
          : [fieldError(`body.memberIds.${i}`, why('person/not-in-club'))],
      );
      if (errors.length > 0) throw validation(errors);

      const existing = await tx.spaceMember.findMany({
        where: { spaceId, memberId: { in: wanted } },
        select: { memberId: true },
      });
      const have = new Set(existing.map((e) => e.memberId));
      const toAdd = wanted.filter((id) => !have.has(id));
      if (toAdd.length > 0) {
        await tx.spaceMember.createMany({
          data: toAdd.map((memberId) => ({
            spaceId,
            memberId,
            role: 'member',
          })),
        });
      }
      return toAdd;
    });

    const added = toAdd.length
      ? await this.prisma.spaceMember.findMany({
          where: { spaceId, memberId: { in: toAdd } },
          include: SPACE_MEMBER_INCLUDE,
        })
      : [];
    if (toAdd.length > 0) {
      this.publish(ctx, access, 'space-members', 'created', toAdd);
      for (const memberId of toAdd) this.hub.disconnectMember(memberId);
    }
    return { added: added.map((row) => toSpaceMemberDto(row, access)) };
  }

  /**
   * Undoes `add`, for everybody at once. Whoever has a part, a word, a thing to bring, a picture or a role in the show by
   * now stays. The page says these reasons (`stillInWhy`).
   */
  async takeBack(
    ctx: RequestContext,
    spaceId: string,
    { memberIds }: TakeBackInput,
  ): Promise<TakeBackResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const takenBack = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const songs = await tx.spaceSong.findMany({
        where: { spaceId },
        select: { parts: true },
      });
      const onSongs = new Set(
        songs.flatMap((s) => peopleOnSong(parseParts(s.parts))),
      );
      const unused = await tx.spaceMember.findMany({
        where: {
          spaceId,
          role: 'member',
          memberId: { in: memberIds },
          member: {
            songTakes: { none: { song: { spaceId } } },
            replies: { none: { rehearsal: { spaceId } } },
            gear: { none: { item: { spaceId } } },
            backstage: { none: { spaceId, removedAt: null } },
            timesSuggested: { none: { poll: { spaceId } } },
            pollAnswers: { none: { time: { poll: { spaceId } } } },
          },
        },
        select: { memberId: true, member: { select: { userId: true } } },
      });
      const takenBack = unused.filter((m) => !onSongs.has(m.memberId));
      const ids = takenBack.map((m) => m.memberId);
      await tx.spaceMember.deleteMany({
        where: { spaceId, memberId: { in: ids } },
      });
      await endAiChats(tx, ids);
      return takenBack;
    });
    const takenBackIds = takenBack.map((m) => m.memberId);
    if (takenBackIds.length > 0) {
      this.publish(ctx, access, 'space-members', 'deleted', takenBackIds);
      // The whole cast is smaller now.
      this.publish(ctx, access, 'rehearsals', 'changed');
      for (const { memberId, member } of takenBack) {
        this.hub.disconnectMember(memberId);
        this.log('show-member-removed', ctx, access, memberId, member);
      }
    }
    return { takenBackIds };
  }

  /** Show admins change a person's show role, and choose parts for somebody who has not done it themselves. */
  async update(
    ctx: RequestContext,
    spaceId: string,
    memberId: string,
    input: UpdateSpaceMemberInput,
  ): Promise<SpaceMemberDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const saved = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      await lockMember(tx, memberId);
      const link = await tx.spaceMember.findUnique({
        where: { spaceId_memberId: { spaceId, memberId } },
        include: SPACE_MEMBER_INCLUDE,
      });
      if (!link) throw notFound(because('person/not-here'));
      if (input.capabilities) {
        if (!mayChooseParts(access, link.member)) {
          throw forbidden(
            because('show/own-parts', { name: memberName(link.member) }),
          );
        }
        await tx.member.update({
          where: { id: memberId },
          data: chosenParts(input.capabilities, link.member, {
            id: access.member.id,
            name: ctx.viewer.name,
          }),
        });
      }
      const updated = await tx.spaceMember.update({
        where: { spaceId_memberId: { spaceId, memberId } },
        data: { role: input.role },
        include: SPACE_MEMBER_INCLUDE,
      });
      const roleChanged = updated.role !== link.role;
      let lowered: string[] = [];
      if (roleChanged) {
        await recordEvent(tx, {
          workspaceId: access.space.workspaceId,
          kind:
            updated.role === 'admin'
              ? 'show-admin-added'
              : 'show-admin-removed',
          actor: ctx.viewer,
          person: updated.member,
          spaceId,
        });
        if (updated.role !== 'admin') {
          await endAiChats(tx, [memberId]);
          lowered = await lowerInvitedBy(tx, access, link.member);
        }
      }
      return { row: updated, roleChanged, lowered };
    });
    const { row, roleChanged, lowered } = saved;
    this.publish(ctx, access, 'space-members', 'updated', [memberId]);
    if (input.capabilities) {
      // Their parts show in the club and in every show they are in.
      this.hub.publish({
        workspaceId: access.space.workspaceId,
        entity: 'members',
        action: 'updated',
        ids: [memberId],
        origin: ctx.clientId,
      });
    }
    if (roleChanged) {
      this.hub.disconnectMember(memberId);
      this.log('show-role-changed', ctx, access, memberId, row.member);
      for (const id of lowered) this.log('show-role-changed', ctx, access, id);
    }
    return toSpaceMemberDto(row, access);
  }

  /**
   * What removing this person would touch: their parts, the upcoming rehearsals they are called to, what only they bring,
   * and how many pictures of theirs stay behind.
   */
  async impact(
    userId: string,
    spaceId: string,
    memberId: string,
  ): Promise<MemberImpactDto> {
    const access = await this.access.space(userId, spaceId);
    if (memberId !== access.member.id && !access.canManage) {
      throw forbidden(because('show/only-admins'));
    }
    const link = await this.prisma.spaceMember.findUnique({
      where: { spaceId_memberId: { spaceId, memberId } },
      select: { memberId: true },
    });
    if (!link) throw notFound(because('person/not-here'));

    const songs = await this.prisma.spaceSong.findMany({
      where: { spaceId },
      select: { id: true, title: true, parts: true },
    });
    const partsBySongId: Record<string, SongPart[]> = {};
    const parts: MemberImpactDto['parts'] = [];
    for (const song of songs) {
      const list = parseParts(song.parts);
      partsBySongId[song.id] = list;
      for (const part of list) {
        if (part.memberIds.includes(memberId)) {
          parts.push({
            songId: song.id,
            songTitle: song.title,
            partName: part.name,
          });
        }
      }
    }

    const shownPeople = (
      await this.prisma.spaceMember.findMany({
        where: { spaceId },
        select: { memberId: true },
      })
    ).map((m) => m.memberId);
    const rehearsals = await this.prisma.rehearsal.findMany({
      where: { spaceId, startsAt: { gt: new Date() } },
      orderBy: { startsAt: 'asc' },
    });
    const upcomingRehearsals = rehearsals
      .filter((r) =>
        calledMemberIds(
          { fullCast: r.fullCast, songIds: parseStringArray(r.songIds) },
          partsBySongId,
          shownPeople,
        ).includes(memberId),
      )
      .map((r) => ({
        id: r.id,
        startsAt: r.startsAt.toISOString(),
        location: r.location,
      }));
    const { list } = await loadList(this.prisma, spaceId);
    const pictures = await this.prisma.backstagePicture.count({
      where: { ...isThere(Date.now()), spaceId, memberId },
    });
    return {
      parts,
      upcomingRehearsals,
      gear: onlyFrom(list, memberId),
      pictures,
    };
  }

  /**
   * Show admins remove anyone; anyone may leave a show. Strips the person from this show's parts. What is lost can be
   * brought back for a while, but not by somebody who left: they have no access any more.
   */
  async remove(
    ctx: RequestContext,
    spaceId: string,
    memberId: string,
  ): Promise<RemoveSpaceMemberResultDto> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    const isSelf = memberId === access.member.id;
    if (!isSelf && !access.canManage) {
      throw forbidden(because('show/only-admins'));
    }
    const outcome = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const link = await tx.spaceMember.findUnique({
        where: { spaceId_memberId: { spaceId, memberId } },
        include: SPACE_MEMBER_INCLUDE,
      });
      if (!link) throw notFound(because('person/not-here'));
      const lost = isSelf ? null : await whatIsLost(tx, link);
      const changed = await stripMemberFromSpaces(tx, memberId, [spaceId]);
      await tx.spaceMember.delete({
        where: { spaceId_memberId: { spaceId, memberId } },
      });
      await endAiChats(tx, [memberId]);
      let lowered: string[] = [];
      if (link.role === 'admin') {
        lowered = await lowerInvitedBy(tx, access, link.member);
        await recordEvent(tx, {
          workspaceId: access.space.workspaceId,
          kind: 'show-admin-removed',
          actor: ctx.viewer,
          person: link.member,
          spaceId,
        });
      }
      const songsChanged = changed.length > 0;
      return { lost, songsChanged, person: link.member, lowered };
    });

    this.publish(ctx, access, 'space-members', 'deleted', [memberId]);
    if (outcome.songsChanged) this.publish(ctx, access, 'songs', 'changed');
    this.publish(ctx, access, 'rehearsals', 'changed');
    this.hub.disconnectMember(memberId);
    this.log('show-member-removed', ctx, access, memberId, outcome.person);
    for (const id of outcome.lowered)
      this.log('show-role-changed', ctx, access, id);
    // An earlier removal cannot be undone any more: they have left by themselves, or this one knows what they said since.
    this.undo.forget({ spaceId, memberId }, isSelf ? undefined : 'set-time');
    if (!outcome.lost) return { undoId: null };
    return this.undo.keep(
      'removed-person',
      { workspaceId: access.space.workspaceId, spaceId, memberId },
      access.member.id,
      outcome.lost,
    );
  }

  /**
   * Undoes a removal: role, parts, takes, rehearsal answers and things to bring as they were. Nobody is taken off a part,
   * and whatever somebody else has done since stays. Whoever is in the show again only gets back parts that are still empty.
   */
  async restore(
    ctx: RequestContext,
    spaceId: string,
    memberId: string,
    { undoId }: UndoInput,
  ): Promise<RestoreSpaceMemberResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const { workspaceId } = access.space;
    const place = { workspaceId, spaceId, memberId };
    const { person, songsChanged, isAdminAgain, ...skipped } =
      await this.undo.use('removed-person', place, undoId, (lost) =>
        this.prisma.$transaction(async (tx) => {
          await lockSpace(tx, spaceId);
          await lockMember(tx, memberId);
          const person = await tx.member.findFirst({
            where: { id: memberId, workspaceId },
            select: { userId: true },
          });
          if (!person) throw notFound(because('person/not-here'));
          const back = await bringBack(tx, place, lost, ctx.viewer);
          return { person, ...back };
        }),
      );

    this.publish(ctx, access, 'space-members', 'created', [memberId]);
    if (songsChanged) this.publish(ctx, access, 'songs', 'changed');
    this.publish(ctx, access, 'rehearsals', 'changed');
    this.hub.disconnectMember(memberId);
    if (isAdminAgain)
      this.log('show-role-changed', ctx, access, memberId, person);
    return skipped;
  }

  private log(
    event: SecurityEvent,
    ctx: RequestContext,
    { space }: SpaceAccess,
    memberId: string,
    person?: Pick<MemberWithUser, 'userId'>,
  ): void {
    logSecurity(event, {
      userId: ctx.viewer.userId,
      targetId: person?.userId ?? memberId,
      spaceId: space.id,
      traceId: ctx.traceId,
    });
  }

  private publish(
    ctx: RequestContext,
    { space }: SpaceAccess,
    entity: PublishInput['entity'],
    action: PublishInput['action'],
    ids?: string[],
  ): void {
    this.hub.publish({
      workspaceId: space.workspaceId,
      spaceId: space.id,
      entity,
      action,
      ids,
      origin: ctx.clientId,
    });
  }
}
