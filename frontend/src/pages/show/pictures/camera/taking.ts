import type { Because } from "@/contracts/problems"
import type { NoCamera } from "@/features/backstage/camera"
import type { Became } from "@/features/backstage/queue"
import type { Files } from "@/features/backstage/small-picture"

/** One picture of a print. Nothing of it is stored or sent before somebody lets it go. */
export interface Taken {
  id: string
  takenAt: number
  files: Promise<Files>
}

/** What lies before the person: one picture, or several from the device under one note. */
export interface Print {
  pictures: Taken[]
  /** The first of them, as it is on the screen. */
  face: HTMLCanvasElement
  note: string
  isKept: boolean
  /** From the files of the device, not from the finder. */
  isChosen: boolean
  /** Files that were chosen with them and are not here. */
  unusable: number
  hasTooMany: boolean
}

/** What was decided last, and what became of it. */
export interface Last {
  print: Print
  wasDropped: boolean
  became: Record<string, Became>
  /** Nobody has answered for a while. */
  isLate: boolean
}

/** Why there is no finder. `file`: a computer, which has none here. */
export type NoFinder = NoCamera | "file"

/** `finder` also while there is none: `why` says so in its place. */
export interface Taking {
  print: Print | null
  last: Last | null
  /** This device has no room for the print that was let go: it is back. */
  hasNoRoom: boolean
}

export type Step =
  | { type: "taken"; print: Print }
  | { type: "note"; note: string }
  | { type: "keep"; isKept: boolean }
  /** One of several is left out, or comes back. `face`: of the first that is there now. */
  | { type: "pictures"; pictures: Taken[]; face: HTMLCanvasElement }
  | { type: "send" | "drop" }
  | { type: "became"; id: string; now: Became }
  | { type: "late" }
  | { type: "undo"; newId: () => string }
  | { type: "noRoom"; print: Print }

export const NOTHING: Taking = { print: null, last: null, hasNoRoom: false }

/** The finder, the print, the finder. What became of the last picture stays until the next one is taken. */
export function taking(state: Taking, step: Step): Taking {
  const { print, last } = state
  switch (step.type) {
    case "taken":
      return { ...NOTHING, print: step.print }
    case "note":
      return print ? { ...state, print: { ...print, note: step.note } } : state
    case "keep":
      return print
        ? { ...state, print: { ...print, isKept: step.isKept } }
        : state
    case "pictures":
      return print
        ? {
            ...state,
            print: { ...print, pictures: step.pictures, face: step.face },
          }
        : state
    case "send":
    case "drop":
      return print
        ? { ...NOTHING, last: decided(print, step.type === "drop") }
        : state
    case "became":
      return last ? { ...state, last: heard(last, step.id, step.now) } : state
    case "late":
      return last ? { ...state, last: { ...last, isLate: true } } : state
    case "undo":
      return last ? { ...NOTHING, print: again(last, step.newId) } : state
    // Somebody may have the next print before them already. It stays, and a toast says the rest.
    case "noRoom":
      return print ? state : { print: step.print, last: null, hasNoRoom: true }
  }
}

export const decided = (print: Print, wasDropped: boolean): Last => ({
  print,
  wasDropped,
  became: {},
  isLate: false,
})

export const heard = (last: Last, id: string, now: Became): Last =>
  !last.wasDropped && last.print.pictures.some((one) => one.id === id)
    ? { ...last, became: { ...last.became, [id]: now }, isLate: false }
    : last

/** The print of a decision that is taken back. What may have arrived comes back under a new id: the old one is deleted. */
export const again = ({ print, wasDropped }: Last, newId: () => string) =>
  wasDropped
    ? print
    : {
        ...print,
        pictures: print.pictures.map((one) => ({ ...one, id: newId() })),
      }

/** What the line says of the last decision. `count`: of how many pictures. */
export type Outcome =
  | { is: "dropped" | "sending" | "gone" }
  | { is: "sent" | "waits"; count: number }
  | { is: "full"; there: number; left: number }
  | { is: "refused"; because?: Because }

/** The worst first: whoever sent ten hears of the one that did not go. */
export function whatBecame({
  print,
  wasDropped,
  became,
  isLate,
}: Last): Outcome {
  if (wasDropped) return { is: "dropped" }
  const news = Object.values(became)
  const refused = news.find((one) => one.is === "refused")
  if (refused) return { is: "refused", because: becauseOf(refused) }
  const there = news.filter((one) => one.is === "there").length
  const gone = news.filter((one) => one.is === "gone").length
  const left = print.pictures.length - there - gone
  // Of what is sent later only a full day has a reason (queue.ts).
  if (news.some(becauseOf)) return { is: "full", there, left }
  if (left > 0 && (isLate || news.some((one) => one.is === "later")))
    return { is: "waits", count: left }
  if (left > 0) return { is: "sending" }
  return there > 0 ? { is: "sent", count: there } : { is: "gone" }
}
const becauseOf = (one: Became) => ("because" in one ? one.because : undefined)
