import { TAB_ID } from "@/app/api/base-api"
import {
  heard,
  isFromProxy,
  readyForChange,
  starts,
} from "@/app/api/server-watch"
import type { AddedBackstageDto } from "@/contracts/api"
import { CLIENT_ID_HEADER } from "@/contracts/constants"
import type { Because } from "@/contracts/problems"
import { QUEUE, setWaiting } from "@/features/backstage/here"
import { isProblemDto } from "@/lib/problem"

/**
 * A picture that somebody has let go waits on this device until the server has it. In IndexedDB, because localStorage
 * holds no files; as bytes, because older iPhones lose blobs there.
 */

const STORE = "entries"
const DAY = 86_400_000
/** Older ones go when Lossify opens, whoever is signed in. The server remembers a deleted id for a day longer. */
export const WAITS_MS = 7 * DAY
/** An answer that takes longer counts as "no connection". */
const ANSWER_MS = 60_000
/** The day is full, the database, or the month: the same picture is not sent again every half minute until there is room. */
const FULL_MS = 3_600_000
const FULL = "backstage/max-day"
const NO_ROOM = new Set(["database-full", "pictures/paused"])

interface Mark {
  id: string
  userId: string
  spaceId: string
  since: number
}
/** What is known of a picture besides its bytes. */
export interface Facts {
  id: string
  userId: string
  spaceId: string
  note: string
  takenAt: number
  isKept: boolean
}
export interface Held extends Mark, Facts {
  /** "refused" stays with its reason until the person deletes it. */
  state: "waiting" | "refused"
  picture: ArrayBuffer
  small: ArrayBuffer
  /** The server may have it, whatever the browser said. */
  wasTried: boolean
  because?: Because
  notBefore?: number
}
/** "Delete this id", until the server has heard it. No bytes any more. */
interface Wish extends Mark {
  state: "remove"
}
type Entry = Held | Wish

const answer = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error!)
  })

async function inStore<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => Promise<T>
): Promise<T> {
  const opening = indexedDB.open(QUEUE, 1)
  opening.onupgradeneeded = () =>
    opening.result.createObjectStore(STORE, { keyPath: "id" })
  const db = await answer(opening)
  // Another tab signs out and deletes everything: let go, or its deletion waits.
  db.onversionchange = () => db.close()
  try {
    const transaction = db.transaction(STORE, mode)
    const written = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error!)
    })
    const result = await work(transaction.objectStore(STORE))
    await written
    return result
  } finally {
    db.close()
  }
}

const all = () =>
  inStore("readonly", (store) => answer<Entry[]>(store.getAll()))

/** Changes an entry only as it is now: meanwhile the person may have taken it back. null: it goes. */
async function change(
  id: string,
  how: (now: Entry | undefined) => Entry | null | undefined
) {
  const left = await inStore("readwrite", async (store) => {
    const next = how(await answer<Entry | undefined>(store.get(id)))
    if (next === null) store.delete(id)
    else if (next) store.put(next)
    return answer(store.count())
  })
  setWaiting(left > 0)
}

/** Fails when there is no room for it, or in a private window that stores nothing. */
export async function keep(
  facts: Facts,
  files: { picture: Blob; small: Blob }
): Promise<Held> {
  // Before the transaction: it would close while something else is awaited.
  const [picture, small] = await Promise.all([
    files.picture.arrayBuffer(),
    files.small.arrayBuffer(),
  ])
  const held: Held = {
    ...facts,
    picture,
    small,
    since: Date.now(),
    wasTried: false,
    state: "waiting",
  }
  await change(facts.id, () => held)
  return held
}

/** Undo of the bin on a picture that was only here. Under a new id: the old one may be deleted on the server by now. */
export const restoreHeld = ({ id, wasTried, ...held }: Held) => {
  const again: Held = {
    ...held,
    id: wasTried ? crypto.randomUUID() : id,
    wasTried: false,
    state: "waiting",
    because: undefined,
    notBefore: undefined,
  }
  return change(again.id, () => again)
}

/**
 * A refused one goes on its way again: there can be room by now, or the club lets everybody add pictures again. Under
 * its own id, because the server has said that it does not have it.
 */
export const sendAgain = (id: string) =>
  change(id, (now) =>
    now?.state === "refused"
      ? { ...now, state: "waiting", because: undefined, notBefore: undefined }
      : undefined
  )

/** Only this person's own, oldest first. */
const mine = async (userId: string) =>
  (await all())
    .filter((entry) => entry.userId === userId)
    .sort((a, b) => a.since - b.since)

/** The pictures of a person that are only here. */
export const heldOf = async (userId: string): Promise<Held[]> =>
  (await mine(userId)).filter((entry) => entry.state !== "remove")

/** Of whoever uses this device: with somebody else everything here goes. */
export const countHeld = async () =>
  (await all()).filter(({ state }) => state !== "remove").length

export const forget = (id: string) => change(id, () => null)

export async function dropOld(now = Date.now()) {
  for (const { id, since } of await all())
    if (now - since > WAITS_MS) await forget(id)
}

type Meaning = "done" | "later" | "refused"
/** "later" waits here and is tried again. Everything else is an answer. */
export const meaning = (status: number, reason?: string): Meaning =>
  status >= 200 && status < 300
    ? "done"
    : status === 0 ||
        status === 401 ||
        status === 408 ||
        status === 429 ||
        status >= 500 ||
        reason === FULL
      ? "later"
      : "refused"

/** Where a field is wrong the outer reason only says so, and the first of the fields says what. */
const whyOf = (body: unknown): Partial<Because> =>
  isProblemDto(body) ? (body.errors?.find(({ reason }) => reason) ?? body) : {}

/** As fetch: RTK Query would keep the bytes in its actions. */
async function ask(
  { spaceId, id }: Pick<Mark, "spaceId" | "id">,
  init: RequestInit
) {
  const later = {
    means: "later" as const,
    because: undefined,
    isThere: false,
    isFull: false,
  }
  try {
    // The bytes of a picture are not sent to a server that is still starting.
    if ((await readyForChange({ isQuiet: true })) !== "awake") return later
    const response = await fetch(`/api/spaces/${spaceId}/backstage/${id}`, {
      ...init,
      credentials: "same-origin",
      headers: { [CLIENT_ID_HEADER]: TAB_ID },
      signal: AbortSignal.timeout(ANSWER_MS),
    })
    // The page of a proxy may say "OK", and the picture would be taken for sent and go from here.
    if (isFromProxy(response)) {
      starts()
      return later
    }
    heard()
    const body: unknown = await response.json().catch(() => null)
    const { reason, values } = whyOf(body)
    const means = meaning(response.status, reason)
    return {
      means,
      // Of what is tried again only the full day is worth a word: that one takes until tomorrow.
      because:
        reason && (means !== "later" || reason === FULL)
          ? { reason, values }
          : undefined,
      isThere: (body as AddedBackstageDto | null)?.isThere === true,
      isFull: reason === FULL || NO_ROOM.has(reason ?? ""),
    }
  } catch {
    return later
  }
}

function add({ note, takenAt, isKept, picture, small, ...ref }: Held) {
  const form = new FormData()
  form.set("note", note)
  form.set("takenAt", new Date(takenAt).toISOString())
  form.set("isKept", String(isKept))
  // Last: the server reads the rest before it takes the files.
  for (const [name, bytes] of Object.entries({ picture, small }))
    form.set(name, new Blob([bytes], { type: "image/jpeg" }), `${name}.jpg`)
  return ask(ref, { method: "PUT", body: form })
}

/** What became of a picture on its way. `gone`: somebody deleted it meanwhile. */
export type Became =
  { is: "there" | "gone" } | { is: "later" | "refused"; because?: Because }

const became = ({
  means,
  because,
  isThere,
}: Awaited<ReturnType<typeof add>>): Became =>
  means === "done" ? { is: isThere ? "there" : "gone" } : { is: means, because }

/** The page or a toast already says what becomes of these. */
export const followed = new Set<string>()

/** When the server said that it has them: until the list of the show is read again, they are nowhere else. */
export const arrivedAt = new Map<string, number>()

type Listener = (id: string, spaceId: string, now: Became) => void
const listeners = new Set<Listener>()
export function onAnswer(listener: Listener) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const tell: Listener = (...news) => {
  for (const listener of listeners) listener(...news)
}

/** Without room on this device: the answer now, or not at all. */
export async function sendAtOnce(
  facts: Facts,
  files: { picture: Blob; small: Blob }
): Promise<Became> {
  const [picture, small] = await Promise.all([
    files.picture.arrayBuffer(),
    files.small.arrayBuffer(),
  ])
  const now = became(
    await add({
      ...facts,
      picture,
      small,
      since: Date.now(),
      wasTried: true,
      state: "waiting",
    })
  )
  tell(facts.id, facts.spaceId, now)
  return now
}

/**
 * Undo, or the bin on a picture that has not arrived. It never stops the request that may be under way: it can have
 * arrived, whatever the browser says. Once it was tried, the wish waits here until the server has heard it.
 */
export async function takeBack({
  id,
  userId,
  spaceId,
}: Pick<Mark, "id" | "userId" | "spaceId">) {
  let isDone = false
  await change(id, (now) => {
    isDone = now !== undefined && now.state !== "remove" && !now.wasTried
    return isDone
      ? null
      : { id, userId, spaceId, since: Date.now(), state: "remove" }
  })
  if (isDone) return
  if ((await ask({ id, spaceId }, { method: "DELETE" })).means !== "later")
    await forget(id)
}

let running: Promise<void> | null = null
let isAskedAgain = false

/** One after the other. What is added while it runs goes along. */
export function flush(userId: string): Promise<void> {
  if (running) isAskedAgain = true
  running ??= send(userId).finally(() => {
    running = null
  })
  return running
}

async function send(userId: string) {
  const tried = new Set<string>()
  const full = new Set<string>()
  for (;;) {
    isAskedAgain = false
    const left = (await mine(userId)).filter(
      (entry) =>
        !tried.has(entry.id) &&
        entry.state !== "refused" &&
        !(entry.state === "waiting" && full.has(entry.spaceId)) &&
        !("notBefore" in entry && (entry.notBefore ?? 0) > Date.now())
    )
    // Wishes to delete go first: a full day, or a picture that hangs, must not hold them back.
    const next = left.find((entry) => entry.state === "remove") ?? left[0]
    if (!next) {
      if (isAskedAgain) continue
      return
    }
    tried.add(next.id)
    if (next.state === "remove") {
      // 404: the show or the person's place in it is gone, and the picture with it.
      if ((await ask(next, { method: "DELETE" })).means === "later") return
      await forget(next.id)
      continue
    }
    await change(next.id, (now) => now && { ...now, wasTried: true })
    const answered = await add(next)
    const now = became(answered)
    const { is } = now
    const because = "because" in now ? now.because : undefined
    if (is === "there") arrivedAt.set(next.id, Date.now())
    await change(next.id, (entry) => {
      if (entry?.state !== "waiting") return undefined
      if (is === "there" || is === "gone") return null
      if (is === "refused") return { ...entry, state: "refused", because }
      return {
        ...entry,
        because,
        notBefore: answered.isFull ? Date.now() + FULL_MS : undefined,
      }
    })
    tell(next.id, next.spaceId, now)
    if (is === "later" && !because) {
      // No connection for one is none for the next.
      for (const other of await heldOf(userId))
        if (other.state === "waiting" && other.id !== next.id && !other.because)
          tell(other.id, other.spaceId, now)
      return
    }
    if (is === "later") full.add(next.spaceId)
  }
}

const AGAIN_MS = 30_000
/** Runs `go` whenever there may be a connection again. Nothing is sent while Lossify is closed. */
export function whenPossible(go: () => void) {
  const shown = () => {
    if (document.visibilityState === "visible") go()
  }
  window.addEventListener("online", go)
  document.addEventListener("visibilitychange", shown)
  const again = setInterval(shown, AGAIN_MS)
  return () => {
    window.removeEventListener("online", go)
    document.removeEventListener("visibilitychange", shown)
    clearInterval(again)
  }
}
