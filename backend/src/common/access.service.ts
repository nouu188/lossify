import { Injectable } from '@nestjs/common';
import type {
  Member,
  Prisma,
  Space,
  Workspace,
} from '../generated/prisma/client';
import type { Role } from '../contracts/api';
import { SHOW_ADMIN_GRACE, isOverForAdmins } from '../contracts/logic';
import { because } from '../contracts/problems';
import { PrismaService } from '../database/prisma.service';
import type { Db } from '../database/prisma.service';
import { forbidden, notFound } from './app-error';
import { parseStringArray } from './json-columns';

export interface WorkspaceAccess {
  workspace: Workspace;
  member: Member;
  isAdmin: boolean;
}

/** Overview and charts: what the caller looks after. */
export interface InsightAccess extends WorkspaceAccess {
  /** The only shows that may be read. null = a club admin, every show. */
  spaceIds: string[] | null;
}

/** Somebody who looks through pictures of a show, who may see nothing else of it when they are not in it. */
export interface HelperAccess {
  space: Space;
  member: Member;
  /** They may open the show itself. */
  inShow: boolean;
}

export interface SpaceAccess {
  space: Space;
  workspace: Workspace;
  member: Member;
  isWorkspaceAdmin: boolean;
  spaceRole: Role | null;
  canManage: boolean;
}

/** Shows whose own admins still have every right: logic.isOverForAdmins as a filter. */
export const notOver = (): Prisma.SpaceWhereInput => ({
  eventAt: { gt: new Date(Date.now() - SHOW_ADMIN_GRACE) },
});

/** For somebody who manages the show: only club admins can still do some things, logic.isOverForAdmins says which. */
export const isOverFor = ({ isWorkspaceAdmin, space }: SpaceAccess): boolean =>
  !isWorkspaceAdmin && isOverForAdmins(space.eventAt.getTime(), Date.now());

/** Club admin, or an admin of at least one of these shows (a coordinator). */
export async function managesShows(
  db: Db,
  member: Pick<Member, 'id' | 'role'>,
  shows: Prisma.SpaceWhereInput = {},
): Promise<boolean> {
  if (member.role === 'admin') return true;
  const managed = await db.spaceMember.findFirst({
    where: { memberId: member.id, role: 'admin', space: shows },
    select: { spaceId: true },
  });
  return managed !== null;
}

/**
 * May read the invite link and add people by email: club admins, and while the club lets them whoever runs a show that
 * is not over. Turning the link on or off, renewing it and removing people stay with club admins.
 */
export async function mayInvite(
  db: Db,
  member: Pick<Member, 'id' | 'role'>,
  workspace: Pick<Workspace, 'showAdminsInvite'>,
): Promise<boolean> {
  if (!workspace.showAdminsInvite) return member.role === 'admin';
  return managesShows(db, member, notOver());
}

/** May read the club's member list, to add people to a show that is not over. */
export const seesMembers = (
  db: Db,
  member: Pick<Member, 'id' | 'role'>,
): Promise<boolean> => managesShows(db, member, notOver());

/** The person has chosen their parts. That stays so when a club admin corrects them, also to none. */
export const choseParts = (
  person: Pick<Member, 'capabilities' | 'partsByName' | 'partsCorrected'>,
): boolean =>
  person.partsCorrected ||
  (person.partsByName === null &&
    parseStringArray(person.capabilities).length > 0);

/**
 * Parts belong to the person. Club admins may always change them, an admin of a show the person is in only while the
 * person has not chosen any: none yet, or filled in by somebody else.
 */
export function mayChooseParts(
  access: Pick<SpaceAccess, 'canManage' | 'isWorkspaceAdmin'> & {
    member: Pick<Member, 'id'>;
  },
  person: Pick<
    Member,
    'id' | 'capabilities' | 'partsByName' | 'partsCorrected'
  >,
): boolean {
  if (access.isWorkspaceAdmin || person.id === access.member.id) return true;
  return access.canManage && !choseParts(person);
}

/** Every authorization decision lives here; the UI only hides controls. 404 hides what the viewer cannot see. */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** Active member of the club (404 otherwise). */
  async workspace(
    userId: string,
    workspaceId: string,
    db: Db = this.prisma,
  ): Promise<WorkspaceAccess> {
    const member = await db.member.findFirst({
      where: { workspaceId, userId },
      include: { workspace: true },
    });
    if (!member) throw notFound();
    const { workspace, ...memberRow } = member;
    return {
      workspace,
      member: memberRow,
      isAdmin: memberRow.role === 'admin',
    };
  }

  /** Club admin (404 for non-members, 403 for members). */
  async workspaceAdmin(
    userId: string,
    workspaceId: string,
  ): Promise<WorkspaceAccess> {
    const access = await this.workspace(userId, workspaceId);
    if (!access.isAdmin) throw forbidden(because('club/only-admins'));
    return access;
  }

  /** Club admin or an admin of a show that is not over, who adds people from this list (403 for other members). */
  async memberList(
    userId: string,
    workspaceId: string,
  ): Promise<WorkspaceAccess> {
    const access = await this.workspace(userId, workspaceId);
    if (!(await seesMembers(this.prisma, access.member)))
      throw forbidden(because('club/only-admins-see-members'));
    return access;
  }

  /**
   * Somebody who may read and fill in the free time of `memberId`: that person, club admins for everybody in the club, and
   * the admins of a show that the person is in and that is not over. For everybody else the 403 is the same whether the id
   * exists or not.
   */
  async freeTimeOf(
    userId: string,
    workspaceId: string,
    memberId: string,
    db: Db = this.prisma,
  ): Promise<WorkspaceAccess> {
    const access = await this.workspace(userId, workspaceId, db);
    if (memberId === access.member.id) return access;
    if (access.isAdmin) {
      const inClub = { id: memberId, workspaceId };
      if ((await db.member.count({ where: inClub })) === 0) throw notFound();
      return access;
    }
    const runsShowOfThem = await db.spaceMember.findFirst({
      where: {
        memberId,
        space: {
          ...notOver(),
          members: { some: { memberId: access.member.id, role: 'admin' } },
        },
      },
      select: { spaceId: true },
    });
    if (!runsShowOfThem) throw forbidden(because('free-time/only-admins'));
    return access;
  }

  /** Somebody who may invite (404 for non-members, 403 for everybody else). */
  async inviter(userId: string, workspaceId: string): Promise<WorkspaceAccess> {
    const access = await this.workspace(userId, workspaceId);
    if (!(await mayInvite(this.prisma, access.member, access.workspace)))
      throw forbidden(because('club/only-admins-invite'));
    return access;
  }

  /** Club admin: every show. Somebody who runs shows: only those. 403 for other members. */
  async insights(userId: string, workspaceId: string): Promise<InsightAccess> {
    const access = await this.workspace(userId, workspaceId);
    if (access.isAdmin) return { ...access, spaceIds: null };
    const managed = await this.prisma.spaceMember.findMany({
      where: { memberId: access.member.id, role: 'admin' },
      select: { spaceId: true },
    });
    if (managed.length === 0) throw forbidden(because('club/only-admins-see'));
    return { ...access, spaceIds: managed.map((m) => m.spaceId) };
  }

  /** Club admin or a person in the show (404 otherwise). */
  async space(
    userId: string,
    spaceId: string,
    db: Db = this.prisma,
  ): Promise<SpaceAccess> {
    const space = await db.space.findUnique({
      where: { id: spaceId },
      include: { workspace: true },
    });
    if (!space) throw notFound();
    const member = await db.member.findFirst({
      where: { workspaceId: space.workspaceId, userId },
    });
    if (!member) throw notFound();
    const spaceMember = await db.spaceMember.findUnique({
      where: { spaceId_memberId: { spaceId, memberId: member.id } },
    });
    const isWorkspaceAdmin = member.role === 'admin';
    if (!isWorkspaceAdmin && !spaceMember) throw notFound();
    const spaceRole = (spaceMember?.role as Role | undefined) ?? null;
    const { workspace, ...spaceRow } = space;
    return {
      space: spaceRow,
      workspace,
      member,
      isWorkspaceAdmin,
      spaceRole,
      canManage: isWorkspaceAdmin || spaceRole === 'admin',
    };
  }

  /** Club admin or show admin (404 hidden, 403 for a plain show member). */
  async spaceManager(userId: string, spaceId: string): Promise<SpaceAccess> {
    const access = await this.space(userId, spaceId);
    if (!access.canManage) throw forbidden(because('show/only-admins'));
    return access;
  }

  /**
   * Whoever may open the show, and the whole club while an admin asks everybody to sort its pictures (404 otherwise, the same
   * whether the show exists or not). Only for the two routes that hand out pictures and take the answers.
   */
  async pictureHelper(userId: string, spaceId: string): Promise<HelperAccess> {
    const found = await this.prisma.space.findUnique({
      where: { id: spaceId },
      include: { pictureSort: { select: { forClub: true } } },
    });
    if (!found) throw notFound();
    const { pictureSort, ...space } = found;
    const member = await this.prisma.member.findFirst({
      where: { workspaceId: space.workspaceId, userId },
    });
    if (!member) throw notFound();
    const inShow =
      member.role === 'admin' ||
      (await this.prisma.spaceMember.count({
        where: { spaceId, memberId: member.id },
      })) > 0;
    if (!inShow && !pictureSort?.forClub) throw notFound();
    return { space, member, inShow };
  }

  /** Club admin, or show admin until the show is over (404 hidden, 403 otherwise): what is only for planning. */
  async planner(userId: string, spaceId: string): Promise<SpaceAccess> {
    const access = await this.spaceManager(userId, spaceId);
    if (isOverFor(access)) throw forbidden(because('show/over'));
    return access;
  }
}
