import { useSyncExternalStore } from "react"

/**
 * Is the server there? One that costs nothing sleeps when nobody asks it for anything, and needs about a minute to
 * start. Until then the proxy in front of it answers in its place, or nobody does. This file alone decides that this is
 * the case and asks until the server answers; everything else waits here (`untilAwake`) and shows it (`useStarting`).
 */

/** How often it is asked, how long that goes on, and how often after that. */
const ASK_MS = 3_000
export const PATIENT_MS = 3 * 60_000
const LATER_MS = 15_000
/** From then on it is no start any more: the host has stopped it, perhaps for days. */
const STOPPED_MS = 10 * 60_000
const SELDOM_MS = 5 * 60_000
/** A question may be held until the server is there. */
const ANSWER_MS = 10_000
/** When a file of the page has arrived and the server still says nothing after this, it is not the connection. */
const GRACE_MS = 3_000
const FILE_MS = 5_000
/** So long nobody asks again after nothing has arrived. */
const OFFLINE_MS = 2_000
/** After this long without a word it may sleep. (The host waits 15 minutes.) */
const QUIET_MS = 10 * 60_000
/** People hear of it after this long. */
export const SAY_MS = 4_000
/** Starting again so soon after it was there belongs to the same start. */
const SAME_START_MS = 10_000

export type Found = "awake" | "starting" | "offline"
/** `held`: too short to be worth a word. `long`: it takes longer than it should. */
export type Starting = "held" | "said" | "long"

let heardAt = Date.now()
let since: number | null = null
/** The last start: when it began, and when it was over. */
let last = { since: 0, until: 0 }
let phase: Starting | null = null
let isWatching = false
let phaseTimers: ReturnType<typeof setTimeout>[] = []
type Outcome = Exclude<Found, "starting">
const waiting = new Set<(outcome: Outcome) => void>()
const listeners = new Set<() => void>()

/** Changes of the person that are held back until the server is there. */
let heldChanges = 0

const tell = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
/** null: the server is there, as far as anybody knows. */
export const useStarting = () => useSyncExternalStore(subscribe, () => phase)
export const useHeldChanges = () =>
  useSyncExternalStore(subscribe, () => heldChanges)

const pause = (ms: number) =>
  new Promise<null>((resolve) => setTimeout(resolve, ms, null))

/** An answer, or null when none comes in time. */
async function get(url: string, ms: number, init?: RequestInit) {
  const giveUp = new AbortController()
  const timer = setTimeout(() => giveUp.abort(), ms)
  try {
    return await fetch(url, {
      cache: "no-store",
      credentials: "same-origin",
      ...init,
      signal: giveUp.signal,
    })
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Every answer of our server has an id. A proxy that speaks for a server that is not there has none. */
export const isOurs = (response: Response) => response.headers.has("X-Trace-Id")

const isPage = (response: Response) =>
  response.headers.get("Content-Type")?.includes("text/html") ?? false

/** Is this the answer of a proxy for a server that is not there? It may be a page that says "OK". */
export function isFromProxy(response: Response): boolean {
  if (isOurs(response)) return false
  const { status } = response
  return (
    (status >= 502 && status <= 504) ||
    ((status < 300 || status >= 500) && isPage(response))
  )
}

function setPhase(next: Starting | null) {
  if (phase === next) return
  phase = next
  tell()
}

function release(outcome: Outcome) {
  const all = [...waiting]
  waiting.clear()
  for (const go of all) go(outcome)
}

function ends() {
  if (since === null) return
  last = { since, until: Date.now() }
  since = null
  phaseTimers.forEach(clearTimeout)
  setPhase(null)
}

/** The server itself has said something. */
export function heard() {
  heardAt = Date.now()
  ends()
  release("awake")
}

/** Nobody has answered since `when`. From now on it is asked every few seconds until it does. */
export function starts(when = Date.now()) {
  if (since !== null) return
  const now = Date.now()
  since = now - last.until < SAME_START_MS ? last.since : when
  const age = now - since
  phaseTimers.forEach(clearTimeout)
  const at = (ms: number, next: Starting) =>
    setTimeout(() => setPhase(next), Math.max(0, ms - age))
  setPhase("held")
  phaseTimers = [at(SAY_MS, "said"), at(PATIENT_MS, "long")]
  void watch()
}

/** null: no answer. */
async function askServer(): Promise<Found | null> {
  const response = await get("/api/health", ANSWER_MS)
  if (!response) return null
  if (isFromProxy(response)) return "starting"
  // Whoever waits asks now. It is over once one of them, or somebody else, has an answer.
  release("awake")
  return "awake"
}

/** Does anything arrive? The page and its files may come from another computer than the answers. */
const hasNetwork = async () =>
  navigator.onLine !== false &&
  (await get("/favicon.svg", FILE_MS, { method: "HEAD" })) !== null

async function find(): Promise<Found> {
  const answer = askServer()
  // While it starts, only silence can still be the connection.
  if (since !== null && (await answer)) return answer as Promise<Found>
  const network = hasNetwork()
  const first = await Promise.race([answer, network.then(() => null)])
  if (first) return first
  if (!(await network)) return (await answer) ?? "offline"
  return (await Promise.race([answer, pause(GRACE_MS)])) ?? "starting"
}

let finding: Promise<Found> | null = null
let offlineAt = 0
/** One look at a time, however many ask. Where nothing arrived a moment ago nothing will now. */
export function look(): Promise<Found> {
  if (Date.now() - offlineAt < OFFLINE_MS) return Promise.resolve("offline")
  finding ??= find()
    .then((found) => {
      offlineAt = found === "offline" ? Date.now() : 0
      return found
    })
    .finally(() => {
      finding = null
    })
  return finding
}

/** Nobody looks at a hidden page, and a forgotten one must not keep the server awake. A change is wanted all the same. */
const untilSeen = () =>
  new Promise<void>((resolve) => {
    const check = () => {
      if (document.visibilityState === "hidden" && heldChanges === 0) return
      document.removeEventListener("visibilitychange", check)
      listeners.delete(check)
      resolve()
    }
    document.addEventListener("visibilitychange", check)
    listeners.add(check)
    check()
  })

/** Somebody has pressed something, or is back on the page. */
let isWanted = false
document.addEventListener("visibilitychange", () => {
  isWanted ||= document.visibilityState === "visible"
})

async function untilNextLook(age: number) {
  const until =
    Date.now() +
    (age < PATIENT_MS ? ASK_MS : age < STOPPED_MS ? LATER_MS : SELDOM_MS)
  isWanted = false
  do await pause(ASK_MS)
  while (since !== null && !isWanted && Date.now() < until)
}

async function watch() {
  if (isWatching) return
  isWatching = true
  while (since !== null) {
    await untilNextLook(Date.now() - since)
    await untilSeen()
    if (since === null) break
    const hadWaiting = waiting.size > 0
    const found = await look()
    if (found === "starting") continue
    if (found === "offline") {
      ends()
      release("offline")
    } else if (!hadWaiting) ends()
  }
  isWatching = false
}

/** Waits for a server that is starting. `aborted`: whoever asked does not need it any more. */
export function untilAwake(signal?: AbortSignal): Promise<Outcome | "aborted"> {
  starts()
  return new Promise((resolve) => {
    const gone = () => done("aborted")
    const done = (outcome: Outcome | "aborted") => {
      waiting.delete(done)
      signal?.removeEventListener("abort", gone)
      resolve(outcome)
    }
    if (signal?.aborted) return resolve("aborted")
    waiting.add(done)
    isWanted = true
    signal?.addEventListener("abort", gone)
  })
}

/** For something that got no answer for a while: is the connection slow, or is the server not there? */
export async function lookBecauseSlow(
  began: number,
  isStillOpen: () => boolean
) {
  if (since !== null) return
  if ((await look()) === "starting" && isStillOpen()) starts(began)
}

/** The page is closing: what the browser still sends on its own goes out now or never. */
let isClosing = false
const closing = new Set<() => void>()
window.addEventListener("pagehide", () => {
  isClosing = true
  for (const go of [...closing]) go()
})
window.addEventListener("pageshow", () => {
  isClosing = false
})

const mayLeave = (event: BeforeUnloadEvent) => event.preventDefault()

function hold(by: 1 | -1) {
  heldChanges += by
  // The browser asks before it closes a page on which something still waits.
  if (heldChanges > 0) window.addEventListener("beforeunload", mayLeave)
  else window.removeEventListener("beforeunload", mayLeave)
  tell()
}

/**
 * Before a change goes out: is anybody there to take it? What a proxy answers for a sleeping server does not say whether
 * the change was saved, so it is better not to be sent before.
 */
export async function readyForChange({
  signal,
  outlives = false,
  isQuiet = false,
}: {
  signal?: AbortSignal
  /** The browser sends it also when the page closes: then it does not wait any longer. */
  outlives?: boolean
  /** Nobody is told that a change waits: somebody signs in or out. */
  isQuiet?: boolean
} = {}): Promise<Outcome | "aborted"> {
  if (outlives && isClosing) return "awake"
  if (since === null) {
    const began = Date.now()
    if (began - heardAt < QUIET_MS) return "awake"
    const found = await look()
    if (found !== "starting") {
      if (found === "awake") heardAt = Date.now()
      return found
    }
    starts(began)
  }
  if (!isQuiet) hold(1)
  const now = new AbortController()
  const go = () => now.abort()
  if (outlives) closing.add(go)
  try {
    const outcome = await untilAwake(
      signal ? AbortSignal.any([signal, now.signal]) : now.signal
    )
    return now.signal.aborted ? "awake" : outcome
  } finally {
    closing.delete(go)
    if (!isQuiet) hold(-1)
  }
}

/** Only for tests: as if the page had just been opened. */
export function forgetServer() {
  ends()
  waiting.clear()
  heardAt = Date.now()
  last = { since: 0, until: 0 }
  finding = null
  offlineAt = 0
  if (heldChanges > 0) {
    heldChanges = 1
    hold(-1)
  }
}
