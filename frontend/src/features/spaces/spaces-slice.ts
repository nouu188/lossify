import { createEntityAdapter, createSlice } from "@reduxjs/toolkit"

import type { Space } from "@/domain/models"
import { mockSpaces } from "@/mocks"

const spacesAdapter = createEntityAdapter<Space>({
  sortComparer: (a, b) => a.eventDate.localeCompare(b.eventDate),
})

const initialState = spacesAdapter.setAll(
  spacesAdapter.getInitialState({ mutationStatus: "idle" as const }),
  mockSpaces
)

const spacesSlice = createSlice({
  name: "spaces",
  initialState,
  reducers: {
    spaceAdded: spacesAdapter.addOne,
    spaceUpdated: spacesAdapter.updateOne,
    spaceRemoved: spacesAdapter.removeOne,
  },
})

export const { spaceAdded, spaceRemoved, spaceUpdated } = spacesSlice.actions
export const spacesReducer = spacesSlice.reducer
export const spacesAdapterSelectors = spacesAdapter.getSelectors()
