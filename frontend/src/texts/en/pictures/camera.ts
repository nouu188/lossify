import type { Day } from "@/texts/day"
import { count, month } from "@/texts/en/words"

/** The page that takes a picture for a show. What becomes of the picture is said by `backstage`, on other pages too. */
export const camera = {
  /** `show`: null while its name is on the way, or without a connection. */
  title: ({ show }: { show: string | null }) =>
    show ? `Take a picture: ${show}` : "Take a picture",
  who: ({ show }: { show: string | null }) =>
    `Everyone in ${show ?? "the show"} and club admins can see pictures here.`,
  /** Under a picture before the press on "Let everyone see it". `n`: how many. */
  unseen: ({ show, n }: { show: string | null; n: number }) =>
    `Nobody has seen ${n > 1 ? "these" : "this"} yet. Everyone in ${show ?? "the show"} and club admins will be able to.`,

  /** In the place of the finder. */
  asking:
    "Your browser will ask if Lossify may use the camera. Choose “Allow”.",
  blocked:
    "Your browser doesn't let Lossify use the camera. You can still use your phone's camera app.",
  busy: "Another app is using the camera. You can still use your phone's camera app.",
  none: "Use your phone's camera app, or choose pictures you already have.",
  file: "Choose pictures from this device.",

  shutter: "Take the picture",
  open: "Open the camera",
  /** Short, under a sign. The other one is read out. */
  have: "Your pictures",
  haveSpoken: "Your pictures, choose from your device",
  turn: "Turn camera",

  /** Read out as soon as the picture is there. */
  shot: "Picture taken.",
  chose: (n: number) => `${count(n, "picture")} chosen.`,
  /** After "Undo". */
  back: "The picture is back.",
  /** Read out for the picture itself. */
  justShot: "The picture you just took",
  /** Not "chosen": that is the word for the pictures that were sorted. */
  chosen: (n: number): string =>
    n === 1 ? "The picture from this device" : "Pictures from this device",
  /** On the first of several: a press shows them one by one. */
  lookAt: (n: number) => `See ${count(n, "picture")}`,
  note: "Note (optional)",
  /** A tick box. */
  keepIt: (d: Day) => `Keep until ${month(d)} ${d.year} for the next show here`,
  drop: "Discard",
  dropAll: (n: number) => `Discard all ${n}`,
  share: "Share",
  download: "Download",
  unusable: (n: number) =>
    n === 1
      ? "1 file can't be used, so it isn't here."
      : `${n} files can't be used, so they aren't here.`,
  tooMany: ({ max }: { max: number }) =>
    `You can add up to ${max} at a time, so these are the first ${max}.`,

  /** The little pile of what was sent in this visit. */
  visit: (n: number) =>
    n === 1 ? "The picture you just sent" : `The ${n} pictures you just sent`,
}
