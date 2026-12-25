import type {
  PollAnswerDto,
  PollTimeDto,
  RehearsalPollDto,
  RehearsalReply,
} from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import { at } from "@/lib/overview.fixture"

/** "an: yes" of Minh An. */
export const says = (
  memberId: string,
  reply: RehearsalReply,
  name = memberId
): PollAnswerDto => ({ memberId, name, reply, setBy: null })

const count = (answers: PollAnswerDto[], called: number) => {
  const of = (reply: RehearsalReply) =>
    answers.filter((answer) => answer.reply === reply).length
  return {
    yes: of("yes"),
    late: of("late"),
    no: of("no"),
    none: called - answers.length,
  }
}

/** Two hours, `day` days after NOW at 19:00 in the club (Wed 23 Dec 2026 at 09:00). `called`: how many people are needed. */
export const aPollTime = (
  day: number,
  answers: PollAnswerDto[] = [],
  { called = 3, ...more }: Partial<PollTimeDto> & { called?: number } = {}
): PollTimeDto => ({
  id: `t${day}`,
  startsAt: at(day * DAY + 10 * HOUR),
  endsAt: at(day * DAY + 12 * HOUR),
  suggestedBy: null,
  answers,
  counts: count(answers, called),
  canSet: false,
  canRemove: false,
  clash: null,
  ...more,
})

/** For "me", "an" and "lan". */
export const aPoll = (
  times: PollTimeDto[],
  more: Partial<RehearsalPollDto> = {}
): RehearsalPollDto => ({
  id: "p",
  spaceId: "s",
  state: "open",
  canManage: false,
  minutes: 120,
  minutesBefore: null,
  note: "",
  location: "Phòng CLB",
  fullCast: false,
  songIds: ["song-1", "song-2"],
  calledMemberIds: ["me", "an", "lan"],
  firstSong: "Tình Cờ",
  answerBy: "2026-12-25",
  times,
  canAddTime: true,
  version: 1,
  ...more,
})
