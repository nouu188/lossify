import {
  createApi,
  fetchBaseQuery,
  retry,
  type BaseQueryApi,
  type BaseQueryFn,
  type FetchArgs,
} from "@reduxjs/toolkit/query/react"

import { takeEarlyResponse } from "@/app/api/early-response"
import { noteLastEvent } from "@/app/api/last-event"
import {
  heard,
  isFromProxy,
  isOurs,
  look,
  lookBecauseSlow,
  readyForChange,
  SAY_MS,
  starts,
  untilAwake,
} from "@/app/api/server-watch"
import { RESYNC_TAGS, TAG_TYPES } from "@/app/api/tags"
import type { RootState } from "@/app/store"
import type { ProblemDto } from "@/contracts/api"
import { CLIENT_ID_HEADER } from "@/contracts/constants"
import {
  onlineChanged,
  sessionEnded,
} from "@/features/app-state/app-state-slice"
import {
  isApiError,
  isProblemDto,
  isRefusal,
  type ApiError,
} from "@/lib/problem"

export type { ApiError } from "@/lib/problem"

/** Identifies this browser tab; echoed in realtime events so the tab can skip its own echo. */
export const TAB_ID = crypto.randomUUID()

/** While one question is open, RTK Query loads nothing again. On a line that has died it would stay open for minutes. */
const LOADING_MS = 15_000

const raw = fetchBaseQuery({
  baseUrl: "/api",
  credentials: "same-origin",
  fetchFn: (input, init) => takeEarlyResponse(input) ?? fetch(input, init),
  prepareHeaders: (headers) => {
    headers.set(CLIENT_ID_HEADER, TAB_ID)
    return headers
  },
})

/** Endpoints where a 401 is an expected answer, not an expired session. */
const NO_SESSION_REDIRECT = new Set([
  "getMe",
  "getAuthConfig",
  "getJoinPreview",
  "devLogin",
  "googleLogin",
  "logout",
])

/** A server that has started may still need a minute to take over the data. After as many tries it is a fault. */
const MOST_ROUNDS = 40
/** The database can be away for a moment. A change that is not saved yet waits for it this long. */
const DATABASE_MS = 30_000
const AGAIN_MS = 3_000

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Answer = Awaited<ReturnType<typeof raw>>
const problemIn = ({ error }: Answer): ProblemDto | null => {
  const body = (error as { data?: unknown } | undefined)?.data
  return isProblemDto(body) ? body : null
}

const NO_CONNECTION: Answer = {
  error: { status: "FETCH_ERROR", error: "No connection" },
}

/** Was the server not there to hear this, because it is still starting? */
async function isStarting(answer: Answer, isQuery: boolean): Promise<boolean> {
  const response = answer.meta?.response
  noteLastEvent(response)
  const problem = problemIn(answer)
  if (problem?.reason === "server-waking") return true
  if (response) {
    if (isOurs(response) || !answer.error || problem) heard()
    return isFromProxy(response)
  }
  // Only a question is asked again. A change without an answer may be saved.
  return isQuery && !!answer.error && (await look()) === "starting"
}

/** A question waits for a server that is starting, for as long as somebody wants the answer. */
async function askUntilHeard(
  request: FetchArgs,
  api: BaseQueryApi,
  extra: object
): Promise<Answer> {
  for (let round = 1; ; round++) {
    const began = Date.now()
    let isOpen = true
    const slow = setTimeout(
      () => void lookBecauseSlow(began, () => isOpen),
      SAY_MS
    )
    const answer = await raw({ timeout: LOADING_MS, ...request }, api, extra)
    isOpen = false
    clearTimeout(slow)
    if (
      api.signal.aborted ||
      !(await isStarting(answer, true)) ||
      round === MOST_ROUNDS
    )
      return answer
    starts(began)
    const outcome = await untilAwake(api.signal)
    if (outcome === "offline") return NO_CONNECTION
    if (outcome === "aborted") return answer
  }
}

/** Sent like a change, but nobody waits for something to be saved: signing in and out, the next pictures to sort. */
const NO_CHANGE = new Set(["devLogin", "googleLogin", "logout", "nextPortion"])

/**
 * A change goes out once. It waits before that while the server is not there, and it is repeated only when our server has
 * said that nothing of it is saved.
 */
async function sendOnce(
  request: FetchArgs,
  api: BaseQueryApi,
  extra: object
): Promise<Answer> {
  const isQuiet = NO_CHANGE.has(api.endpoint)
  // Such a change goes out also when the page closes.
  const outlives = request.keepalive === true
  const first = Date.now()
  for (let round = 1; ; round++) {
    const outcome = await readyForChange({
      signal: api.signal,
      outlives,
      isQuiet,
    })
    if (outcome !== "awake") return NO_CONNECTION
    // Not timed out: it may be saved although the answer is late.
    const answer = await raw(request, api, extra)
    const isWaking = await isStarting(answer, false)
    // The page says so, also when this change is given back.
    if (isWaking) starts()
    const { reason, saved } = problemIn(answer) ?? {}
    if (saved !== "no" || round === MOST_ROUNDS || api.signal.aborted)
      return answer
    if (isWaking) continue
    if (reason === "database-away" && Date.now() - first < DATABASE_MS)
      await pause(AGAIN_MS)
    else return answer
  }
}

/** When something was asked for. What the server has confirmed since then is newer (waiting-lines.ts). */
interface Meta {
  askedAt: number
}

type BaseQuery = BaseQueryFn<
  string | FetchArgs,
  unknown,
  ApiError,
  object,
  Meta
>

const withErrors: BaseQuery = async (args, api, extra) => {
  const meta: Meta = { askedAt: performance.now() }
  const request = typeof args === "string" ? { url: args } : args
  const res = await (api.type === "query" ? askUntilHeard : sendOnce)(
    request,
    api,
    extra
  )
  if (!res.error) {
    if (!(api.getState() as RootState).appState.online)
      api.dispatch(onlineChanged(true))
    return { data: res.data, meta }
  }

  const e = res.error
  const offline = e.status === "FETCH_ERROR" || e.status === "TIMEOUT_ERROR"
  const problem = problemIn(res)
  const retryAfterHeader = res.meta?.response?.headers.get("Retry-After")
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : undefined

  if (offline && !(api.getState() as RootState).appState.hasStream)
    api.dispatch(onlineChanged(false))
  if (e.status === 401 && !NO_SESSION_REDIRECT.has(api.endpoint))
    api.dispatch(sessionEnded())

  const error: ApiError = {
    status: e.status as ApiError["status"],
    problem,
    offline,
    ...(retryAfter !== undefined && Number.isFinite(retryAfter)
      ? { retryAfter }
      : {}),
  }
  return { error, meta }
}

/** Every few seconds while somebody sorts pictures. No number of the club follows from them. */
const NOT_IN_OVERVIEW = new Set(["nextPortion", "savePortion"])

/**
 * What needs somebody follows from everything, and this tab hears nothing of its own changes from the server.
 * A refusal means that the page missed something: the reader's role, or that a show is gone.
 */
const withFreshPages: BaseQuery = async (args, baseApi, extra) => {
  const res = await withErrors(args, baseApi, extra)
  if (baseApi.type !== "mutation") return res
  if (isRefusal(res.error)) baseApi.dispatch(catchUp())
  else if (!res.error?.offline && !NOT_IN_OVERVIEW.has(baseApi.endpoint))
    baseApi.dispatch(refreshOverview())
  return res
}

// RTK allows either maxRetries or retryCondition, not both: the attempt cap lives in the condition.
export const baseQuery = retry(withFreshPages, {
  // queries only; attempts 1 and 2 back off 1 s and 2 s (RTK exponential)
  retryCondition: (error, _args, { attempt, baseQueryApi }) =>
    baseQueryApi.type === "query" &&
    attempt <= 2 &&
    isApiError(error) &&
    (error.offline ||
      (typeof error.status === "number" && error.status >= 500)),
})

export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: TAG_TYPES,
  refetchOnFocus: false,
  refetchOnReconnect: false, // the realtime `hello` resync replaces both
  // Somebody who comes back finds the page as it was (keep-known.ts).
  keepUnusedDataFor: 60 * 60,
  endpoints: () => ({}),
})

type Invalidation = ReturnType<typeof api.util.invalidateTags>
const refreshOverview = (): Invalidation =>
  api.util.invalidateTags(["ClubOverview"])
/** Loads again who the reader is, and everything on the page that others can change. */
export const catchUp = (): Invalidation => api.util.invalidateTags(RESYNC_TAGS)
