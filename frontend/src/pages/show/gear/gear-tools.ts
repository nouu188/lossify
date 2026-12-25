import type { ShownShow } from "@/app/api/gear-changes"
import type { SpaceMemberDto } from "@/contracts/api"
import type { GearActions } from "@/pages/show/gear/use-gear"

/** What every row of the list needs besides its own thing. */
export interface GearTools {
  space: ShownShow
  meId: string
  canManage: boolean
  /** Is in the show, so that they can bring something. A club admin may run it without. */
  isMember: boolean
  isOver: boolean
  members: SpaceMemberDto[]
  /** "Tam Lê", also for somebody who has left. */
  nameOf: (memberId: string) => string
  /** How many things each person is down for. */
  carried: Map<string, number>
  actions: GearActions
  /** Somebody new brings a thing, by a tap on a name or from the list. */
  choose: (thing: string, memberIds: string[]) => void
  editNote: (thing: string) => void
}
