import { originalOf, type DriveRef } from "@/contracts/links"
import { MINUTE } from "@/contracts/logic"

/** One file after the other: browsers drop several that begin in the same moment. */
const APART_MS = 700
/** A frame that goes too early takes a slow download with it. */
const KEPT_MS = 10 * MINUTE

const PREFIX = "Lossify.originals.v1."

interface Waiting {
  spaceId: string
  ref: DriveRef
}
/** Pressed for, and not asked for yet. It lives with the page: when the tab closes, only what was asked for counts. */
let waiting: Waiting[] = []

const stored = (spaceId: string): string[] => {
  try {
    return JSON.parse(
      window.localStorage.getItem(PREFIX + spaceId) ?? "[]"
    ) as string[]
  } catch {
    return []
  }
}
/** The files this computer has asked for, or is about to. Whether they arrived nobody here knows. */
export const askedOriginals = (spaceId: string): string[] => [
  ...stored(spaceId),
  ...waiting
    .filter((one) => one.spaceId === spaceId)
    .map(({ ref }) => ref.driveId),
]
const remember = (spaceId: string, driveId: string) => {
  const all = new Set([...stored(spaceId), driveId])
  try {
    window.localStorage.setItem(PREFIX + spaceId, JSON.stringify([...all]))
  } catch {
    // Blocked or full storage: the next visit begins from the start.
  }
}
export function forgetAsked(spaceId: string) {
  waiting = waiting.filter((one) => one.spaceId !== spaceId)
  try {
    window.localStorage.removeItem(PREFIX + spaceId)
  } catch {
    // Nothing was stored.
  }
}
/** After logging out. */
export function forgetOriginals() {
  waiting = []
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => window.localStorage.removeItem(key))
  } catch {
    // Nothing was stored.
  }
}

/** Google sends the file to a frame that nobody sees. What comes instead of a file can do nothing there. */
function ask(ref: DriveRef) {
  const frame = document.createElement("iframe")
  frame.hidden = true
  frame.setAttribute("sandbox", "allow-downloads")
  frame.referrerPolicy = "no-referrer"
  frame.src = originalOf(ref)
  document.body.append(frame)
  setTimeout(() => frame.remove(), KEPT_MS)
}

let running: Promise<void> | null = null
const run = async () => {
  while (waiting.length > 0) {
    const [{ spaceId, ref }, ...others] = waiting
    waiting = others
    ask(ref)
    remember(spaceId, ref.driveId)
    await new Promise((done) => setTimeout(done, APART_MS))
  }
  running = null
}

/**
 * Downloads the originals from Google Drive, one after the other, and behind those of an earlier press. The frames belong
 * to no page: a download goes on when somebody closes the sheet or leaves the show. Done when nothing waits any more.
 */
export function downloadOriginals(
  spaceId: string,
  refs: readonly DriveRef[]
): Promise<void> {
  waiting = [...waiting, ...refs.map((ref) => ({ spaceId, ref }))]
  running ??= run()
  return running
}
