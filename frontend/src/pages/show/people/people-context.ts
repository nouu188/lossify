import type { SpaceDto, SpaceMemberDto } from "@/contracts/api"
import type { useFreeTime } from "@/pages/show/rehearsals/use-schedule-data"

/** What the list and an open row need from the page. */
export interface PeopleContext {
  space: SpaceDto
  meId: string | null
  /** Everybody in the show. */
  people: SpaceMemberDto[]
  /** Only show admins may read it. For everybody else it stays unknown. */
  freeTime: ReturnType<typeof useFreeTime>
  now: number
  /** The show has been played: nobody owes it anything anymore. */
  isOver: boolean
}
