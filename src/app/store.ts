import { configureStore } from "@reduxjs/toolkit"

import { loadPersistedState, savePersistedState } from "@/app/persistence"
import { rootReducer } from "@/app/root-reducer"

const defaultState = rootReducer(undefined, { type: "app/initialized" })

export const store = configureStore({
  reducer: rootReducer,
  preloadedState: loadPersistedState(defaultState),
})

let persistenceTimer: ReturnType<typeof setTimeout> | undefined

store.subscribe(() => {
  if (persistenceTimer) {
    clearTimeout(persistenceTimer)
  }

  persistenceTimer = setTimeout(() => {
    savePersistedState(store.getState())
  }, 150)
})

export type AppDispatch = typeof store.dispatch
