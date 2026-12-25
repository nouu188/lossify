import { count } from "@/texts/en/words"

const many = (n: number) => count(n, "picture")

/** On Home the row may be about another show than the poster above it. `show`: its name then. */
interface Of {
  n: number
  show: string | null
}
const name = "Backstage"
const spoken = (show: string | null, what: string) =>
  [name, show, what].filter(Boolean).join(", ")

/**
 * The pictures that the people of a show take in Lossify: the row on Home and above the albums, and what becomes of a
 * picture that somebody has let go, wherever they are by then. The rest is in the pack `pictures`.
 */
export const backstage = {
  name,
  take: "Take a picture",
  /** The same button on a computer, which has no camera for this. */
  choose: "Choose pictures",

  /** Nothing there yet. */
  whole: "Pictures for everyone in the show",
  count: many,
  fresh: (n: number) => count(n, "new picture"),
  waiting: (n: number) => `${many(n)} waiting to be sent`,
  /** The person has added all that one may in a day. */
  tomorrow: (n: number) => `${many(n)} ${n === 1 ? "is" : "are"} sent tomorrow`,
  stuck: (n: number) => `${many(n)} couldn't be sent`,
  /** To its admins, on the day of a show. */
  hint: "Add one of the stage, for a quicker set-up next time.",
  /** `line`: one of those above. */
  ofShow: ({ show, line }: { show: string; line: string }) =>
    /^\d/.test(line) ? `${show}, ${line}` : `${show}. ${line}`,
  /** Read out for the little pile with its words. */
  pile: {
    fresh: ({ n, show }: Of) =>
      spoken(show, n === 1 ? "see the new picture" : `see ${n} new pictures`),
    album: ({ n, show }: Of) =>
      spoken(show, n === 1 ? "see the picture" : `see all ${n} pictures`),
    stuck: ({ n, show }: Of) =>
      spoken(
        show,
        n === 1
          ? "see the picture that couldn't be sent"
          : `see ${n} pictures that couldn't be sent`
      ),
  },

  /** The solid button under a picture that nobody has seen yet. */
  send: "Let everyone see it",
  /** Somebody goes away without a decision. It stands over other pages, so it says which pictures it means. */
  unseen: ({ n, isChosen }: { n: number; isChosen: boolean }) =>
    `Nobody has seen the ${n > 1 ? `${n} pictures` : "picture"} you just ${isChosen ? "chose" : "took"}.`,
  sending: "Sending the picture…",
  sent: (n: number) =>
    n > 1
      ? `Everyone can see the ${n} pictures now.`
      : "Everyone can see it now.",
  waits: (n: number) =>
    `Waiting for a connection. ${n > 1 ? "They're" : "It's"} sent when you open Lossify online.`,
  /** The day is full: `there` of them went, `left` did not. */
  full: ({ there, left }: { there: number; left: number }) =>
    [
      there > 0
        ? `Everyone can see ${many(there)} now.`
        : "You've added all you can today.",
      there > 0
        ? `The other ${left === 1 ? "one is" : `${left} are`}`
        : left === 1
          ? "This one is"
          : `These ${left} are`,
      "sent tomorrow, when you open Lossify.",
    ].join(" "),
  dropped: "Picture discarded.",
  gone: "This picture was just deleted.",
  /** `why`: a whole sentence, the reason of the server. null: one that this version does not know. */
  refused: ({ why }: { why: string | null }) =>
    ["Couldn't send it.", why].filter(Boolean).join(" "),
  noRoomHere:
    "There's no room on this device to hold the picture. Share or download it, and add it when you're online.",
  see: "See pictures",

  signOut: {
    title: (n: number) =>
      n === 1
        ? "1 picture hasn't been sent"
        : `${n} pictures haven't been sent`,
    why: (n: number) =>
      `If you sign out now, ${n === 1 ? "it's" : "they're"} deleted from this device.`,
    stay: "Stay signed in",
    go: "Sign out",
  },
}
