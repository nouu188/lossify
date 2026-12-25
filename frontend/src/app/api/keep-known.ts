import type { Middleware } from "@reduxjs/toolkit"

import { api } from "@/app/api/base-api"
import type { AppDispatch, RootState } from "@/app/store"
import { isRefusal } from "@/lib/problem"

/** As old as an answer may be to be shown without asking again. Longer than this nobody has listened for changes. */
const FRESH_MS = 60_000

const { removeQueryResult } = api.internalActions
type Key = Parameters<typeof removeQueryResult>[0]["queryCacheKey"]
const ASK = `${api.reducerPath}/executeQuery`

interface Asked {
  type: string
  payload?: unknown
  meta: {
    /** true: it was not sent, because the answer is here already. */
    condition?: boolean
    arg: {
      queryCacheKey: Key
      endpointName: string
      originalArgs: unknown
      subscribe?: boolean
    }
  }
}
const isAsked = (action: unknown): action is Asked =>
  (action as Asked).type.startsWith(ASK)

/** `api` does not know them by name here: they are added in endpoints/. */
type Endpoints = Record<
  string,
  { initiate: (arg: unknown, options: object) => () => unknown }
>

/**
 * Shows a page that somebody comes back to as they left it, and asks for what is new behind it.
 *
 * RTK Query throws away what no open page uses with the first change that concerns it, and everything whenever the
 * event stream starts anew. The page was then empty for a moment, short, and jumped when its content came. Here such an
 * answer only counts as outdated: the next page that uses it shows it at once and loads it again. One that the server
 * refuses then goes: whoever was taken out of a show must not go on reading it.
 */
export const keepKnown: Middleware = (store) => {
  const dispatch = store.dispatch as AppDispatch
  const cache = () => (store.getState() as RootState).api
  /** To be loaded again by the next page that uses them. */
  const outdated = new Set<Key>()
  /** Actions on their way at this moment. RTK Query drops outdated answers within one, and unused ones by a timer. */
  let depth = 0
  let refused: Key | null = null

  const isUsed = (key: Key) =>
    dispatch(api.util.getMiddlewareState())?.getSubscriptionCount(key) !== 0
  const isOld = (key: Key) => {
    const { queries, provided } = cache()
    const since = queries[key]?.fulfilledTimeStamp
    // What belongs to no tag never changes: a search in the catalogue, the settings of the server.
    const canChange = Boolean(provided.keys[key]?.length)
    return canChange && since !== undefined && Date.now() - since > FRESH_MS
  }

  return (next) => (action) => {
    if (api.util.resetApiState.match(action)) outdated.clear()
    if (removeQueryResult.match(action)) {
      const { queryCacheKey } = action.payload
      const isKnown = cache().queries[queryCacheKey]?.data !== undefined
      if (depth > 0 && isKnown && refused !== queryCacheKey) {
        outdated.add(queryCacheKey)
        return
      }
      outdated.delete(queryCacheKey)
    }

    const pass = () => {
      depth++
      try {
        return next(action)
      } finally {
        depth--
      }
    }
    if (!isAsked(action)) return pass()
    const { condition, arg } = action.meta
    const key = arg.queryCacheKey
    /** A page opens with an answer that is here already. */
    const opens = condition && arg.subscribe
    if (opens && !isUsed(key) && isOld(key)) outdated.add(key)
    if (action.type === `${ASK}/fulfilled`) outdated.delete(key)
    const result = pass()

    if (!outdated.has(key)) return result
    if (opens) {
      const { endpointName, originalArgs } = arg
      dispatch(
        (api.endpoints as Endpoints)[endpointName].initiate(originalArgs, {
          subscribe: false,
          forceRefetch: true,
        })
      )
    } else if (isRefusal(action.payload)) {
      refused = key
      dispatch(removeQueryResult({ queryCacheKey: key }))
      refused = null
    }
    return result
  }
}
