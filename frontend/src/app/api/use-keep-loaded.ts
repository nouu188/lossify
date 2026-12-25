import type { ThunkAction, UnknownAction } from "@reduxjs/toolkit"
import { useEffect } from "react"

import { api } from "@/app/api/base-api"
import { useAppStore } from "@/app/hooks"
import type { RootState } from "@/app/store"

type Use = ThunkAction<
  { unsubscribe: () => void },
  RootState,
  unknown,
  UnknownAction
>
/** `api` does not know them by name here: they are added in endpoints/. */
type Endpoints = Record<string, { initiate: (arg: unknown) => Use }>

/**
 * For a page that takes the whole screen for a while and is left again. All that is loaded stays in use meanwhile, so
 * that Back finds the pages before as they were, also without a connection. Otherwise it would go after a minute, or at
 * once with a change that concerns it. This asks the server for nothing: only what changes is loaded again.
 */
export function useKeepLoaded() {
  const store = useAppStore()
  useEffect(() => {
    const endpoints = api.endpoints as Endpoints
    const kept = Object.values(store.getState().api.queries).flatMap((one) =>
      one?.endpointName && one.data !== undefined
        ? [
            store.dispatch(
              endpoints[one.endpointName].initiate(one.originalArgs)
            ),
          ]
        : []
    )
    return () => kept.forEach((one) => one.unsubscribe())
  }, [store])
}
