import type { ReactNode } from "react"

import { all } from "@/texts/en/words"
import { say } from "@/texts/say"

/** The first questions after joining. `starting`: for someone whose own club has no show yet. */
export const welcome = {
  tab: "Welcome",
  skip: "Skip for now",
  hi: ({ given }: { given: string }) => `Hi ${given}`,
  /** `club` is set in bold. */
  lead: ({ club }: { club: ReactNode }) =>
    say`You're in ${club}. Two short questions before you start.`,
  leadStarting: ({ club }: { club: ReactNode }) =>
    say`You've started ${club}. Two short questions about you first, then the club.`,

  parts: "What do you sing or play?",
  partsWhy:
    "Choose everything you can do. Show admins see this when they choose who plays.",
  partsWhyStarting:
    "Choose everything you can do. You and your show admins see this when you choose who plays.",

  freeTime: "When are you free?",
  freeTimeWhy:
    "Show admins see this when they plan rehearsals. A rough idea is enough. You can change it later.",
  freeTimeWhyStarting:
    "Lossify uses this when you plan rehearsals. A rough idea is enough. You can change it later.",

  /** The last step. */
  club: "Set up the club",
  clubWhy:
    "Invite people and create the first show. The Club page shows you each step.",
  openClub: "Open the club",
  done: "What happens next",
  /** `shows`: their names. May be none. */
  shows: (shows: string[]) =>
    shows.length > 0
      ? `You're already in ${all(shows)}. Find ${shows.length === 1 ? "it" : "them"} on Home.`
      : "Your shows appear on Home once a show admin adds you.",
  songs:
    "Open a song to hear the recording, see the key and practise on your phone.",
  rehearsals:
    "When a rehearsal is planned, answer so the show admins know if you're coming.",
  toHome: "Go to Home",
}
