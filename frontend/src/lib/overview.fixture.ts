import type {
  ClubOverviewDto,
  OverviewRehearsalDto,
  OverviewShowDto,
  PersonRefDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"

/** Wed 23 Dec 2026, 09:00 in Ho Chi Minh City. */
export const NOW = Date.parse("2026-12-23T02:00:00.000Z")
export const at = (ms: number) => new Date(NOW + ms).toISOString()

export const person = (name: string): PersonRefDto => ({
  memberId: name.toLowerCase(),
  name,
})

/** Everything about it is settled. Each test takes something away. */
export const aShow = (
  days: number,
  {
    space,
    ...open
  }: Partial<Omit<OverviewShowDto, "space">> & {
    space?: Partial<SpaceSummaryDto>
  } = {}
): OverviewShowDto => ({
  space: {
    id: `in-${days}`,
    workspaceId: "w",
    name: `Show ${days}`,
    description: "",
    eventAt: at(days * DAY + 10 * HOUR),
    venue: "Main Hall",
    cover: { ink: "jade", motif: "moon" },
    version: 1,
    memberCount: 12,
    lineupCount: 10,
    ideaCount: 0,
    myRole: "admin",
    canManage: true,
    mySongCount: 1,
    lineupSeconds: 2400,
    lineupEstimated: false,
    ...space,
  },
  needPeople: 0,
  incomplete: 0,
  notRehearsed: 0,
  readySongs: 4,
  silent: 1,
  noFreeTime: [],
  rehearsals: [],
  polls: [],
  gear: { bringBy: null, things: 0, here: 0, nobody: [], silent: [] },
  ...open,
})

export const aRehearsal = (
  start: number,
  waitingFor: string[] = []
): OverviewRehearsalDto => ({
  id: "r1",
  startsAt: at(start),
  endsAt: at(start + 2 * HOUR),
  location: "Phòng CLB",
  called: waitingFor.length + 3,
  yes: 2,
  late: 1,
  no: 0,
  waitingFor: waitingFor.map(person),
})

export const anOverview = (
  shows: OverviewShowDto[],
  more: Partial<ClubOverviewDto> = {}
): ClubOverviewDto => ({
  scope: "club",
  joined: 24,
  invited: 0,
  inNoShow: [],
  noSong: [],
  noParts: [],
  shows,
  clashes: [],
  requests: 0,
  reportedAnswers: 0,
  ...more,
})
