import { createEntityAdapter, createSlice } from "@reduxjs/toolkit"

import type { Song } from "@/domain/models"
import { mockSongs } from "@/mocks"

const songsAdapter = createEntityAdapter<Song>({
  sortComparer: (a, b) => a.title.localeCompare(b.title, "vi"),
})

const initialState = songsAdapter.setAll(
  songsAdapter.getInitialState(),
  mockSongs
)

const catalogSlice = createSlice({
  name: "catalog",
  initialState,
  reducers: {
    songAdded: songsAdapter.addOne,
    songUpdated: songsAdapter.updateOne,
  },
})

export const { songAdded, songUpdated } = catalogSlice.actions
export const catalogReducer = catalogSlice.reducer
export const songsAdapterSelectors = songsAdapter.getSelectors()
