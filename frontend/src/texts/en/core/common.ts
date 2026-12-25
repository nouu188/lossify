import type { ReactNode } from "react"

import { count } from "@/texts/en/words"
import { say } from "@/texts/say"

/**
 * Words and sentences of many pages. A text goes in here when it says the same thing in the same place everywhere:
 * a button, a label. What stands in the middle of a sentence belongs to that sentence. When a language may want two
 * words for two places, write two texts instead.
 */
export const common = {
  add: "Add",
  adding: "Adding…",
  cancel: "Cancel",
  /** To the page before. Where the page behind the link is known, it is named instead. */
  back: "Back",
  change: "Change",
  /** Takes a choice back. Emptying a text field is another word in Vietnamese. */
  clear: "Clear",
  close: "Close",
  done: "Done",
  edit: "Edit",
  /** The way out of a question that deletes, cancels or turns off something. */
  keepIt: "Keep it",
  /** The way out of a question about leaving. */
  stay: "Stay",
  /** Throws away what was typed. */
  discard: "Discard",
  loading: "Loading…",
  /** Takes a song, a part or a value away from where it stands. A person is another word in Vietnamese. */
  remove: "Remove",
  rename: "Rename",
  retry: "Try again",
  save: "Save",
  saving: "Saving…",
  undo: "Undo",

  /** What more than one page offers to do. */
  addByEmail: "Add by email",
  addPeople: "Add people",
  addSong: "Add song",
  chooseWhoPlays: "Choose who plays",
  copyLink: "Copy link",
  goHome: "Go to Home",
  logOut: "Sign out",
  invitePeople: "Invite people",
  markFreeTime: "Mark my free time",
  newShow: "New show",
  open: "Open",
  openShow: "Open the show",
  planRehearsal: "Plan a rehearsal",
  showEverybody: "Show everyone",
  /** The menu with what else can be done with something. `name`: a person, a song, a section. */
  moreFor: ({ name }: { name: string }) => `More for ${name}`,

  /** The pages by name: tabs, headings, links back. One name for a page, wherever it is. */
  pages: {
    home: "Home",
    shows: "Shows",
    club: "Club",
    me: "Me",
    overview: "Overview",
    people: "People",
    charts: "Charts",
    history: "History",
    settings: "Settings",
    /** The running order in the app. */
    lineup: "Setlist",
    ideas: "Ideas",
    rehearsals: "Rehearsals",
    pictures: "Pictures",
    /** The page to print. */
    setlist: "Setlist",
    stage: "Stage view",
    freeTime: "Free time",
    privacy: "Privacy",
  },

  /** Behind the reader's own name. */
  you: "(you)",
  notJoinedYet: "Not joined yet",
  /** Read out behind the name of a handle: what kind of button it is. */
  sortable: "sortable",
  timeZone: "Time zone",

  notSaved: "Couldn't save this change.",
  nobodyAdded: "Couldn't add anyone. Try again.",
  draftRestored: "Your unsaved changes are still here.",
  /** `name` is set in bold. */
  typeToConfirm: ({ name }: { name: ReactNode }) =>
    say`Type ${name} to confirm`,
  needsConnection: "You're offline. Try again when you're connected.",
  tooManyTries: (seconds: number) =>
    `Too many attempts. Try again in ${seconds < 120 ? count(seconds, "second") : count(Math.ceil(seconds / 60), "minute")}.`,
}
