import { LIMITS } from "@/contracts/constants"
import { all, countdown } from "@/texts/en/words"

type Show = { show: string }

/** The frame of a show, its form, and who got a part in it. */
export const show = {
  /** After "Couldn't load". */
  what: "this show",
  /** Names the strip of tabs. */
  tabs: "Pages of this show",
  /** On the cover, under the day. */
  over: "This show is over",
  onStage: (days: number) => `On stage ${countdown(days)}`,
  /** Opens the page for paper. */
  printSetlist: "Print setlist",
  /** The menu on the cover. */
  more: "Edit or delete this show",
  edit: "Edit show",
  delete: {
    action: "Delete show",
    question: ({ show }: Show) => `Delete ${show}?`,
    why: "This also deletes its setlist, ideas, rehearsals, gear list, links to pictures and backstage pictures. Pictures in Google Drive stay there and the people stay in the club. This can't be undone.",
    keep: "Keep it",
    done: ({ show }: Show) => `Deleted ${show}`,
    failed: ({ show }: Show) => `Couldn't delete ${show}.`,
  },

  /** What someone has got, under their name. */
  newParts: (songs: { title: string; parts: string[] }[]) =>
    songs.map(({ title, parts }) => `${all(parts)} in “${title}”`).join("; "),

  form: {
    why: "You can add songs and people next.",
    name: "Show name",
    /** On the cover, until there is a name. */
    unnamed: "Your show",
    date: "Date",
    startTime: "Start time",
    past: "This date is in the past.",
    /** To a show admin, whose rights on the show end with this date. */
    pastForGood:
      "This date is in the past. Once you save it, only a club admin can change it back.",
    /** Behind either of them, when the date is more than 30 days ago and the show has backstage pictures. */
    losesPictures:
      "Its backstage pictures will be gone too, except the ones that are kept. After three days they can't be brought back.",
    /** Under a new date for a show that is over, to its show admins. */
    askClubAdmin: "Ask a club admin to change the date.",
    venue: "Venue",
    description: "Description",
    changeCover: "Change cover",
    keepCover: "Keep this cover",
    save: "Save show",
    create: "Create show",
    saved: ({ show }: Show) => `Saved ${show}`,
    created: ({ show }: Show) => `Created ${show}`,
    failed: ({ show }: Show) =>
      `Couldn't save ${show}. What you typed is still here.`,
    /** Under a field. */
    wrong: {
      noName: "Enter a show name",
      longName: `The show name can be up to ${LIMITS.nameMax} characters`,
      noDate: "Choose a date",
      noTime: "Choose a start time",
      longVenue: `The venue can be up to ${LIMITS.venueMax} characters`,
      longDescription: `The description can be up to ${LIMITS.descriptionMax} characters`,
    },
  },
}
