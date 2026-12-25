import { count, minutes } from "@/texts/en/words"

/** The page Shows, and what its rows and Home say about a show in one line (pages/shows/show-facts.ts). */
export const shows = {
  noSongs: "No songs yet",
  /** Said to someone who is in shows, but in none that is still to come. */
  noneAhead: "You have no upcoming shows",
  seeAll: "See all shows",
  /** `estimated`: some songs have no length and are counted as four minutes. */
  lineup: ({
    songs,
    minutes: long,
    estimated,
  }: {
    songs: number
    minutes: number
    estimated: boolean
  }) => `${count(songs, "song")}, ${estimated ? "about " : ""}${minutes(long)}`,
  /** The reader's own part in it. */
  mine: {
    songs: (songs: number) => `You have ${count(songs, "song")}`,
    noSongs: "You don't have a song yet",
    notInIt: "You're not in this show",
    /** The show is over. */
    past: (songs: number) => `You performed ${count(songs, "song")}`,
  },

  what: "your shows",
  /** Above the shows that are over, while nothing is ahead: in the whole club for its admins, else for the reader. */
  nothingAhead: {
    club: "There are no upcoming shows.",
    yours: "You have no upcoming shows.",
  },
  past: "Past shows",
  /** Behind the last of them, for two weeks. */
  pictures: "Pictures",
  picturesOf: ({ show }: { show: string }) => `Pictures of “${show}”`,
  /** The same while people sort them. */
  sort: "Sort pictures",
  sortOf: ({ show }: { show: string }) => `Sort the pictures of “${show}”`,
  /** For a club admin, who makes the first one. */
  first: {
    title: "No shows yet",
    text: "Create the first show, then add people and songs.",
  },
  /** For everyone else, who waits to be added to one. */
  waiting: {
    title: "You're not in a show yet",
    text: "Your shows appear here once a show admin adds you.",
  },
}
