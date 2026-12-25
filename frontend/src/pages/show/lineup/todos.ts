import type { LineupSection, SongDto, SpaceMemberDto } from "@/contracts/api"
import { longVoiceRuns, sameKeyRuns, type showNeeds } from "@/contracts/logic"
import {
  asksForFreeTime,
  canStillPlan,
  freeTimeNeed,
  gearNeed,
  songsNeed,
  type Need,
} from "@/lib/needs"
import type { Texts } from "@/texts"

/** Something that is open in the lineup, in the words of `lib/needs.ts`. */
export interface Todo extends Pick<Need, "title" | "why" | "urgency"> {
  /** `?todo=` in the address. */
  key: string
  /** The lineup shows only these songs while the item is picked. Empty: it is about people. */
  songIds: string[]
  action?:
    | { kind: "cast" }
    | { kind: "rehearse" }
    | { kind: "remind"; names: string[] }
    /** Leads to the other view, the things to bring. */
    | { kind: "gear"; label: string }
}

/** What the show still needs and hints about the running order, what is most pressed for time first. */
export function buildTodos(
  t: Texts,
  {
    needs: { needPeople, incomplete, notRehearsed, noFreeTime },
    gear,
    lineup,
    songs,
    daysLeft,
    isBooked,
    nameOf,
  }: {
    needs: ReturnType<typeof showNeeds<SongDto, SpaceMemberDto>>
    lineup: LineupSection[]
    songs: SongDto[]
    /** What to bring. null: not known. `daysLeft`: until everything has to be there. */
    gear: (Parameters<typeof gearNeed>[1] & { daysLeft: number }) | null
    /** Until the show. 0: it is today. */
    daysLeft: number
    /** Any rehearsal lies ahead. */
    isBooked: boolean
    nameOf: (id: string) => string
  }
): Todo[] {
  const byId = new Map(songs.map((s) => [s.id, s]))
  const order = lineup
    .flatMap((s) => s.songIds)
    .flatMap((id) => byId.get(id) ?? [])
  const show = { songs: order.length, daysLeft, isBooked }
  const ids = (list: SongDto[]) => list.map((s) => s.id)

  const todos: Todo[] = []
  const bring = gear && gearNeed(t, gear, gear.daysLeft)
  if (bring) {
    const { kind, label, ...words } = bring
    todos.push({
      key: kind,
      ...words,
      songIds: [],
      action: { kind: "gear", label },
    })
  }
  if (needPeople.length > 0)
    todos.push({
      key: "unassigned",
      ...songsNeed(t, "people", needPeople.length, show),
      songIds: ids(needPeople),
      action: { kind: "cast" },
    })
  if (!canStillPlan(daysLeft)) return todos

  if (notRehearsed.length > 0)
    todos.push({
      key: "not-rehearsed",
      ...songsNeed(t, "rehearse", notRehearsed.length, show),
      songIds: ids(notRehearsed),
      action: { kind: "rehearse" },
    })
  if (noFreeTime.length > 0 && asksForFreeTime(notRehearsed.length, daysLeft)) {
    const names = noFreeTime.map((p) => p.name)
    todos.push({
      key: "no-free-time",
      ...freeTimeNeed(t, { names, you: false }, daysLeft),
      songIds: [],
      action: { kind: "remind", names },
    })
  }
  if (incomplete.length > 0)
    todos.push({
      key: "missing-links",
      ...songsNeed(t, "incomplete", incomplete.length, show),
      songIds: ids(incomplete),
    })
  todos.sort((a, b) => a.urgency - b.urgency)

  // Hints: nobody has to follow them, so they never press.
  const numberOf = (id: string) => order.findIndex((s) => s.id === id) + 1
  const span = (run: string[]) => ({
    from: numberOf(run[0]),
    to: numberOf(run[run.length - 1]),
  })
  const { hints } = t.needs
  for (const run of longVoiceRuns(
    lineup,
    Object.fromEntries(songs.map((s) => [s.id, s.parts]))
  )) {
    const name = nameOf(run.memberId)
    todos.push({
      key: `voice-${run.memberId}-${run.songIds[0]}`,
      title: hints.voice({ name, songs: run.songIds.length }),
      why: hints.voiceWhy({ name, ...span(run.songIds) }),
      urgency: Infinity,
      songIds: run.songIds,
    })
  }
  for (const run of sameKeyRuns(order))
    todos.push({
      key: `key-${run.songIds[0]}`,
      title: hints.sameKey({ songs: run.songIds.length }),
      why: hints.sameKeyWhy({ key: run.tone, ...span(run.songIds) }),
      urgency: Infinity,
      songIds: run.songIds,
    })
  return todos
}
