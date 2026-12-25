import type { ReactNode } from "react"

import { count } from "@/texts/en/words"
import { say, type Wrap } from "@/texts/say"

type Song = { song: string }
/** `section`: null for a song that stays an idea. */
type Added = Song & { section: string | null }

/** The song ideas of a show, and adding one. */
export const ideas = {
  /** After "Couldn't load". */
  what: "the song ideas",
  title: "Song ideas",
  /** The button here, and the dialog that it opens. */
  add: "Suggest a song",
  empty: "No song ideas yet",
  emptyWhy: "Suggest a song you'd like to perform. Others can like it.",
  emptyOver: "No song ideas",
  emptyOverWhy: "This show is over.",
  hint: "Like the songs you want to perform.",
  hintOver: "These songs weren't in the setlist.",
  order: "Order",
  mostLiked: "Most liked",
  newest: "Newest",
  find: "Find in song ideas",
  findWhat: "Find a song or an artist",
  noMatch: ({ find }: { find: string }) => `No idea matches “${find}”.`,

  suggestedByYou: "Suggested by you",
  /** `name`: null when whoever suggested it has left the club. */
  suggestedBy: ({ name }: { name: string | null }) =>
    `Suggested by ${name ?? "a former member"}`,
  /** Buttons with a sign only: play and stop. */
  listen: ({ song }: Song) => `Listen to ${song}`,
  stop: ({ song }: Song) => `Stop ${song}`,
  /** The heart. */
  like: ({ song, likes }: Song & { likes: number }) =>
    `Like ${song}${likes > 0 ? `, ${count(likes, "like")}` : ""}`,
  likeFailed: "Couldn't save your like.",

  delete: "Delete idea",
  /** The same for the reader's own idea. */
  deleteOwn: "Delete my idea",
  deleteOwnOf: ({ song }: Song) => `Delete my idea, ${song}`,
  /** Asked when somebody has a part in it, or somebody else likes it. */
  deleteWhy:
    "People already have a part in this song or like it. You can undo this straight away, and everything comes back.",
  notBack: ({ song }: Song) => `Couldn't restore “${song}”.`,
  /** A song that was deleted from the setlist. */
  backInIdeas: ({ song }: Song) => `“${song}” is back in Ideas`,

  toLineup: {
    action: "Add to setlist",
    actionOf: ({ song }: Song) => `Add to setlist, ${song}`,
    whichSection: "Which section?",
    /** Leads to the setlist, when it has no section to put a song in. */
    noSection: "Create a section in the setlist first",
    alreadyIn: ({ song }: Song) => `“${song}” is already in the setlist.`,
    gone: "This section or song was just deleted. Here's the latest list.",
    failed: ({ song }: Song) => `Couldn't add “${song}” to the setlist.`,
    /** Undo did not work. */
    stillIn: ({ song }: Song) =>
      `Couldn't undo. “${song}” is still in the setlist.`,
  },

  /** Also after adding a song from the dialog. */
  added: ({ song, section }: Added) =>
    `Added “${song}” to ${section ? `“${section}”` : "Ideas"}`,

  /** First step of the dialog: find the song. */
  search: {
    back: "Back to search",
    label: "Song title, or a YouTube, SoundCloud or Spotify link",
    /** Empties the field. */
    clear: "Clear",
    hint: "If you paste a link, the title is filled in for you.",
    /** Over the first choice, only read out. */
    typed: "What you typed",
    useText: ({ text }: { text: string }) => `Use “${text}”`,
    useTextWhy: "Fill in the rest yourself",
    useLink: "Use this link",
    useLinkWhy: "Type the title yourself",
    fromClub: "Already in your club",
    fromCatalogue: "Found online",
    /** Under a title. `artist` may be empty. */
    alreadyHere: ({ artist }: { artist: string }) =>
      [artist, "already in this show"].filter(Boolean).join(", "),
    reading: "Reading the title from the link…",
    onlyOutside:
      "This link won't play in Lossify, but people can still open it.",
    notRead: "Couldn't read this link.",
    failed:
      "Couldn't search. Try again in a moment, or fill in the song yourself.",
    offline: "You need a connection to search for songs.",
    busy: "Couldn't search online. Try again in a minute.",
    nothing: "No songs found. You can still use what you typed.",
    /** Only read out. */
    found: (songs: number) => `${count(songs, "song")} found`,
  },

  /** Second step: the details. */
  details: {
    title: "Title",
    artist: "Artist",
    ourKey: "Our key",
    ourKeyLike: "e.g. Am",
    recordingKey: "Key of the recording",
    recordingKeyLike: "e.g. Bm",
    /** `mark`: "♩ = 92 4/4", from a show that had this song. */
    tempoFromBefore: ({ mark }: { mark: ReactNode }) =>
      say`Tempo from the earlier show: ${mark}`,
    link: "Recording link",
    linkWrong: "Paste the whole link. It starts with https://",
    linkPlays: "Plays in Lossify.",
    findOnYouTube: "Find on YouTube",
    newTab: "(opens in a new tab)",
    note: "Note",
    noteLike: "Why this song, or how to perform it",
    where: "Add to",
    ideas: "Ideas, not in the setlist yet",
    submit: ({ section }: { section: string | null }) =>
      `Add to ${section ?? "Ideas"}`,
    submitAndNext: "Add and find another",
    offline:
      "You're offline. What you typed is still here. Try again when you're connected.",
    failed: ({ song }: Song) => `Couldn't add “${song}”. Try again.`,
    /** `name`: who suggested it, null when nobody knows. `link` opens the song that is there. */
    duplicate: ({
      song,
      inLineup,
      name,
      strong,
      link,
    }: Song & {
      inLineup: boolean
      name: string | null
      strong: Wrap
      link: Wrap
    }) =>
      say`${strong(song)} is ${inLineup ? "already in the setlist" : "already in Ideas"}${!inLineup && name ? `, suggested by ${name}` : ""}. ${link("Open it")}, or if yours is another version, add that to the title, for example “${song} (acoustic)”.`,
  },

  /** A song went from the setlist back to the ideas. Its place in the rehearsals ahead is lost, also when it is undone. */
  returned: ({ title }: { title: string }) => `Moved “${title}” to Ideas`,
  returnedFrom: ({
    title,
    rehearsals,
  }: {
    title: string
    rehearsals: number
  }) =>
    `Moved “${title}” to Ideas and removed it from ${count(rehearsals, "rehearsal")}.`,
}
