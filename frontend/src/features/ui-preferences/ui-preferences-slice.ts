import { createSlice, type PayloadAction } from "@reduxjs/toolkit"

interface UiPreferencesState {
  isSidebarOpen: boolean
}

const initialState: UiPreferencesState = {
  isSidebarOpen: true,
}

const uiPreferencesSlice = createSlice({
  name: "uiPreferences",
  initialState,
  reducers: {
    sidebarOpenChanged(state, action: PayloadAction<boolean>) {
      state.isSidebarOpen = action.payload
    },
  },
})

export const { sidebarOpenChanged } = uiPreferencesSlice.actions
export const uiPreferencesReducer = uiPreferencesSlice.reducer
