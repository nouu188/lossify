import { createSlice, type PayloadAction } from "@reduxjs/toolkit"

import type { EntityId, MockRole } from "@/domain/models"

interface SessionState {
  currentUserId: EntityId
  role: MockRole
  isAuthenticated: boolean
}

const initialState: SessionState = {
  currentUserId: "member-minh-an",
  role: "member",
  isAuthenticated: false,
}

const sessionSlice = createSlice({
  name: "session",
  initialState,
  reducers: {
    startMockSession(
      state,
      action: PayloadAction<{ userId: EntityId; role: MockRole }>
    ) {
      state.currentUserId = action.payload.userId
      state.role = action.payload.role
      state.isAuthenticated = true
    },
    switchMockRole(state, action: PayloadAction<MockRole>) {
      state.role = action.payload
    },
    endMockSession(state) {
      state.isAuthenticated = false
    },
  },
})

export const { endMockSession, startMockSession, switchMockRole } =
  sessionSlice.actions
export const sessionReducer = sessionSlice.reducer
