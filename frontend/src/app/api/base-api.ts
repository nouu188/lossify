import {
  createApi,
  fetchBaseQuery,
  retry,
  type BaseQueryFn,
  type FetchArgs,
} from "@reduxjs/toolkit/query/react"

import { takeEarlyResponse } from "@/app/api/early-response"
import { RESYNC_TAGS, TAG_TYPES } from "@/app/api/tags"
import type { RootState } from "@/app/store"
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

const withErrors: BaseQueryFn<string | FetchArgs, unknown, ApiError> = async (
  args,
  api,
  extra
) => {
  const request = typeof args === "string" ? { url: args } : args
  // Not for a change: it may be saved although the answer is late.
  const timeout = api.type === "query" ? LOADING_MS : undefined
  const res = await raw({ timeout, ...request }, api, extra)
  if (!res.error) {
    if (!(api.getState() as RootState).appState.online)
      api.dispatch(onlineChanged(true))
    return { data: res.data, meta: res.meta }
  }

  const e = res.error
  const offline = e.status === "FETCH_ERROR" || e.status === "TIMEOUT_ERROR"
  const body = (e as { data?: unknown }).data
  const problem = isProblemDto(body) ? body : null
  const retryAfterHeader = res.meta?.response?.headers.get("Retry-After")
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : undefined

  if (offline) api.dispatch(onlineChanged(false))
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
  return { error }
}

/** Every few seconds while somebody sorts pictures. No number of the club follows from them. */
const NOT_IN_OVERVIEW = new Set(["nextPortion", "savePortion"])

/**
 * What needs somebody follows from everything, and this tab hears nothing of its own changes from the server.
 * A refusal means that the page missed something: the reader's role, or that a show is gone.
 */
const withFreshPages: typeof withErrors = async (args, baseApi, extra) => {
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
  keepUnusedDataFor: 60,
  endpoints: () => ({}),
})

type Invalidation = ReturnType<typeof api.util.invalidateTags>
const refreshOverview = (): Invalidation =>
  api.util.invalidateTags(["ClubOverview"])
/** Loads again who the reader is, and everything on the page that others can change. */
export const catchUp = (): Invalidation => api.util.invalidateTags(RESYNC_TAGS)
