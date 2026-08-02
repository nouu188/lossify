import {
  createEntityAdapter,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit"

import type { EntityId, Workspace } from "@/domain/models"
import { mockWorkspaces } from "@/mocks"

const workspacesAdapter = createEntityAdapter<Workspace>()

const initialState = workspacesAdapter.setAll(
  workspacesAdapter.getInitialState({
    activeWorkspaceId: mockWorkspaces[0]?.id ?? "",
  }),
  mockWorkspaces
)

const workspaceSlice = createSlice({
  name: "workspace",
  initialState,
  reducers: {
    workspaceSelected(state, action: PayloadAction<EntityId>) {
      state.activeWorkspaceId = action.payload
    },
  },
})

export const { workspaceSelected } = workspaceSlice.actions
export const workspaceReducer = workspaceSlice.reducer
export const workspaceAdapterSelectors = workspacesAdapter.getSelectors()
