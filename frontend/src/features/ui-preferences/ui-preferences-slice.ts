import { createSlice, type PayloadAction } from "@reduxjs/toolkit"

export type LineupLayout = "list" | "table"
export type PeopleOrder = "name" | "songs"

/** Choices remembered on this device (see app/store.ts). */
export interface UiPreferencesState {
  isSidebarOpen: boolean
  /** null: not chosen yet, so each person gets the layout that suits their role. */
  lineupLayout: LineupLayout | null
  /** The people of a show by name, or whoever is on the most songs first. */
  peopleOrder: PeopleOrder
}

export const initialUiPreferences: UiPreferencesState = {
  isSidebarOpen: true,
  lineupLayout: null,
  peopleOrder: "name",
}

const uiPreferencesSlice = createSlice({
  name: "uiPreferences",
  initialState: initialUiPreferences,
  reducers: {
    sidebarOpenChanged(state, action: PayloadAction<boolean>) {
      state.isSidebarOpen = action.payload
    },
    lineupLayoutChanged(state, action: PayloadAction<LineupLayout>) {
      state.lineupLayout = action.payload
    },
    peopleOrderChanged(state, action: PayloadAction<PeopleOrder>) {
      state.peopleOrder = action.payload
    },
  },
})

export const { sidebarOpenChanged, lineupLayoutChanged, peopleOrderChanged } =
  uiPreferencesSlice.actions
export const uiPreferencesReducer = uiPreferencesSlice.reducer
