import { configureStore } from "@reduxjs/toolkit"
import { setupListeners } from "@reduxjs/toolkit/query"

import { api } from "@/app/api/base-api"
import { keepKnown } from "@/app/api/keep-known"
import "@/app/api/endpoints"
import {
  appStateReducer,
  initialAppState,
  type AppState,
} from "@/features/app-state/app-state-slice"
import {
  initialUiPreferences,
  uiPreferencesReducer,
  type UiPreferencesState,
} from "@/features/ui-preferences/ui-preferences-slice"

const PREFS_KEY = "Lossify.prefs.v1"

interface PersistedPrefs {
  uiPreferences?: Partial<UiPreferencesState>
  activeWorkspaceId?: string | null
}

/** localStorage may be blocked (private windows); every access is guarded. */
function loadPrefs(): PersistedPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    return raw ? (JSON.parse(raw) as PersistedPrefs) : {}
  } catch {
    return {}
  }
}

const prefs = loadPrefs()

export const store = configureStore({
  reducer: {
    [api.reducerPath]: api.reducer,
    appState: appStateReducer,
    uiPreferences: uiPreferencesReducer,
  },
  preloadedState: {
    appState: {
      ...initialAppState,
      activeWorkspaceId: prefs.activeWorkspaceId ?? null,
    } satisfies AppState,
    uiPreferences: { ...initialUiPreferences, ...prefs.uiPreferences },
  },
  middleware: (getDefault) => getDefault().concat(keepKnown, api.middleware),
  // By default the page hears of an answer or a change in the cache one picture later than of everything else. What a tap
  // changes in two places would then move twice.
  enhancers: (getDefault) => getDefault({ autoBatch: { type: "tick" } }),
})

setupListeners(store.dispatch)

let persistTimer: ReturnType<typeof setTimeout> | undefined
store.subscribe(() => {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    const state = store.getState()
    const payload: PersistedPrefs = {
      uiPreferences: state.uiPreferences,
      activeWorkspaceId: state.appState.activeWorkspaceId,
    }
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(payload))
    } catch {
      // Storage is optional: the app works without remembering preferences.
    }
  }, 300)
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
export type AppStore = typeof store
