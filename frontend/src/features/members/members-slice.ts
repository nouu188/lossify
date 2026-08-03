import { createEntityAdapter, createSlice } from "@reduxjs/toolkit"

import type { Member } from "@/domain/models"
import { mockMembers } from "@/mocks"

const membersAdapter = createEntityAdapter<Member>({
  sortComparer: (a, b) => a.name.localeCompare(b.name, "vi"),
})

const initialState = membersAdapter.setAll(
  membersAdapter.getInitialState(),
  mockMembers
)

const membersSlice = createSlice({
  name: "members",
  initialState,
  reducers: {
    memberAdded: membersAdapter.addOne,
    memberUpdated: membersAdapter.updateOne,
  },
})

export const { memberAdded, memberUpdated } = membersSlice.actions
export const membersReducer = membersSlice.reducer
export const membersAdapterSelectors = membersAdapter.getSelectors()
