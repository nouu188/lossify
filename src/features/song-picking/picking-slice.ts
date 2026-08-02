import { createEntityAdapter, createSlice } from "@reduxjs/toolkit"

import type { SongPick } from "@/domain/models"
import { mockSongPicks } from "@/mocks"

const songPicksAdapter = createEntityAdapter<SongPick>({
  sortComparer: (a, b) => a.createdAt.localeCompare(b.createdAt),
})

const initialState = songPicksAdapter.setAll(
  songPicksAdapter.getInitialState(),
  mockSongPicks
)

const pickingSlice = createSlice({
  name: "picking",
  initialState,
  reducers: {
    songPickAdded: songPicksAdapter.addOne,
    songPickUpdated: songPicksAdapter.updateOne,
  },
})

export const { songPickAdded, songPickUpdated } = pickingSlice.actions
export const pickingReducer = pickingSlice.reducer
export const songPickAdapterSelectors = songPicksAdapter.getSelectors()
