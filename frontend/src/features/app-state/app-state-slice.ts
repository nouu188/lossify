import { createSlice, type PayloadAction } from "@reduxjs/toolkit"

export interface AppState {
  /** false after a network failure; true again after any successful request. */
  online: boolean
  /** "ended" after a 401 on a request that needs a session: pages give way to the login page, which says why. */
  session: "open" | "ended" | "logged-out"
  /** Club the user last looked at (persisted). */
  activeWorkspaceId: string | null
}

export const initialAppState: AppState = {
  online: true,
  session: "open",
  activeWorkspaceId: null,
}

const appStateSlice = createSlice({
  name: "appState",
  initialState: initialAppState,
  reducers: {
    onlineChanged(state, action: PayloadAction<boolean>) {
      state.online = action.payload
    },
    sessionEnded(state) {
      // A late answer to a page that was still open while logging out says nothing new.
      if (state.session === "open") state.session = "ended"
    },
    sessionOpened(state) {
      state.session = "open"
    },
    loggedOut(state) {
      state.session = "logged-out"
    },
    workspaceSelected(state, action: PayloadAction<string | null>) {
      state.activeWorkspaceId = action.payload
    },
  },
})

export const {
  loggedOut,
  onlineChanged,
  sessionEnded,
  sessionOpened,
  workspaceSelected,
} = appStateSlice.actions
export const appStateReducer = appStateSlice.reducer
