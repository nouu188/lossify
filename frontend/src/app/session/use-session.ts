import type { MembershipDto, UserDto } from "@/contracts/api"
import { DEFAULT_TIMEZONE } from "@/contracts/constants"
import { useAppSelector } from "@/app/hooks"
import { useGetMeQuery } from "@/app/api/endpoints/auth"

export interface Session {
  me: { user: UserDto } | null
  /** The club in use: the one this device remembers, else the last (MeDto.memberships says which that is). */
  membership: MembershipDto | null
  workspaceId: string | null
  memberId: string | null
  timezone: string
  isClubAdmin: boolean
  /** Runs at least one show, or the club. */
  managesShows: boolean
  /** May read the club's member list: club admins, and whoever runs a show that is not over. */
  seesMembers: boolean
  /** May share the invite link and add people by email. */
  canInvite: boolean
  /** The club's part vocabulary. */
  parts: string[]
}

export function useSession(): Session {
  const { data: me } = useGetMeQuery()
  const activeWorkspaceId = useAppSelector(
    (state) => state.appState.activeWorkspaceId
  )
  const memberships = me?.memberships ?? []
  const membership =
    memberships.find((m) => m.workspaceId === activeWorkspaceId) ??
    memberships.at(-1) ??
    null

  return {
    me: me ? { user: me.user } : null,
    membership,
    workspaceId: membership?.workspaceId ?? null,
    memberId: membership?.memberId ?? null,
    timezone: membership?.timezone ?? DEFAULT_TIMEZONE,
    isClubAdmin: membership?.role === "admin",
    managesShows: membership?.managesShows ?? false,
    seesMembers: membership?.seesMembers ?? false,
    canInvite: membership?.canInvite ?? false,
    parts: membership?.parts ?? [],
  }
}
