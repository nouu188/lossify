import type { When } from "@/texts/day"
import { all, count, minutes, when } from "@/texts/en/words"

/**
 * A rehearsal whose time is being chosen: on the tab Rehearsals and in the planner. What Home says as well is in
 * core/shared.ts, under `poll`.
 */
export const polls = {
  /** Over the rehearsals that have a time, below those that have none yet. */
  planned: "Planned",
  /** Leads there, past several rehearsals without a time. */
  toPlanned: "See planned rehearsals",
  passed: "These times have passed.",
  /** For somebody who followed a link to it. */
  isGone: "This rehearsal isn't planned any more.",
  /** Read out. `name`: shared.poll.nameInside */
  edit: ({ name }: { name: string }) => `Edit ${name}`,
  more: ({ name }: { name: string }) => `More for ${name}`,

  /** Under a time. A guess from the free time of those who have not answered it. */
  freeOfSilent: (people: number) =>
    `${people} of those who haven't answered ${people === 1 ? "is" : "are"} free then.`,
  /** The same where nobody was asked yet. Whoever suggested the time is not counted. */
  free: (others: number) =>
    others === 0
      ? "Nobody else has marked this time as free."
      : `${count(others, "other person", "other people")} ${others === 1 ? "is" : "are"} free then.`,

  /** Opens the names. */
  answered: ({ people, needed }: { people: number; needed: number }) =>
    `${people} of ${count(needed, "person", "people")} ${people === 1 ? "has" : "have"} answered`,
  haveAnswered: "Answered",
  /** Under a name. `times`: "Thu 31 Dec 19:00". */
  person: {
    allTimes: "Can come to every time",
    late: ({ times }: { times: string[] }) => `Late ${all(times)}`,
    no: ({ times }: { times: string[] }) => `Can't come ${all(times)}`,
    none: ({ times }: { times: string[] }) => `No answer ${all(times)}`,
    /** They have not answered at all, but these are in their free time. */
    free: ({ times }: { times: string[] }) => `Free ${all(times)}`,
  },
  /** Writing down what somebody said. */
  sheet: {
    title: ({ name }: { name: string }) => `When can ${name} come?`,
    /** What they answered themselves stands there without buttons. */
    ownWord: ({ name }: { name: string }) =>
      `Only ${name} can change their own answers.`,
    free: "Free",
    next: "Next person",
  },

  /** About a rehearsal that has a time. */
  again: {
    open: "Choosing a new time. The old time stands until a new one is set.",
    choose: "Choose a new time",
    keep: "Keep this time",
    keepQuestion: ({ when: w }: { when: When }) => `Keep ${when(w)}?`,
    /** Answers to the other times, from others. */
    keepText: (people: number) =>
      `${count(people, "person has", "people have")} answered the other times. Those answers will be removed.`,
    chooseOn: "Keep choosing",
    kept: "The rehearsal stays at its time",
    notKept: "Couldn't save this.",
    asked: ({ names }: { names: string[] }) =>
      `${all(names)} ${names.length === 1 ? "suggests" : "suggest"} another time.`,
  },

  cancelQuestion: ({ name, isAll }: { name: string; isAll: boolean }) =>
    `Cancel ${isAll ? name : `the rehearsal for ${name}`}?`,
  cancelled: ({ name, isAll }: { name: string; isAll: boolean }) =>
    `Cancelled ${isAll ? name : `the rehearsal for ${name}`}`,

  planner: {
    /** The two ways to a time. */
    how: "How to set the time",
    now: "Set the time now",
    together: "Choose together",
    addTime: "Add this time",
    /** `times`: at least one. */
    chosen: (times: number) => `${count(times, "time")} chosen`,
    remove: ({ when: w }: { when: When }) => `Take off ${when(w)}`,
    removeQuestion: "Take this time off?",
    /** In the grid two times can lie under one finger, so it says which one goes. */
    removeText: ({ when: w, others }: { when: When; others: number }) =>
      `${when(w)}. ${count(others, "other person has", "other people have")} answered it.`,
    removeAction: "Take it off",
    answers: (people: number) => count(people, "answer"),
    place: "Place (if you know it)",
    start: "Start choosing",
    /** People who can come to one of the times have to answer once more. */
    longer: ({ people, minutes: n }: { people: number; minutes: number }) =>
      `${count(people, "person has", "people have")} answered for ${minutes(n)}. If it gets longer, they'll be asked again.`,
    started: "People can answer now",
    startedText: "Send this to the group chat so everyone knows.",
    notStarted: "Couldn't start choosing.",
    /** Somebody was faster than whoever is changing the times. The time stands below it. */
    isSet: "The time is set",
  },
}
