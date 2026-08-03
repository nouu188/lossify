import {
  createEntityAdapter,
  createSlice,
  type PayloadAction,
  type Update,
} from "@reduxjs/toolkit"

import type {
  Activity,
  Assignment,
  AvailabilitySlot,
  RehearsalSession,
  Section,
  SpaceSong,
} from "@/domain/models"
import {
  mockActivity,
  mockAssignments,
  mockAvailability,
  mockRehearsalSessions,
  mockSections,
  mockSpaceSongs,
} from "@/mocks"

const sectionsAdapter = createEntityAdapter<Section>({
  sortComparer: (a, b) => a.order - b.order,
})
const spaceSongsAdapter = createEntityAdapter<SpaceSong>({
  sortComparer: (a, b) => a.order - b.order,
})
const assignmentsAdapter = createEntityAdapter<Assignment>()
const availabilityAdapter = createEntityAdapter<AvailabilitySlot>({
  sortComparer: (a, b) => a.start.localeCompare(b.start),
})
const rehearsalSessionsAdapter = createEntityAdapter<RehearsalSession>({
  sortComparer: (a, b) => a.start.localeCompare(b.start),
})
const activityAdapter = createEntityAdapter<Activity>({
  sortComparer: (a, b) => b.createdAt.localeCompare(a.createdAt),
})

const initialState = {
  sections: sectionsAdapter.setAll(
    sectionsAdapter.getInitialState(),
    mockSections
  ),
  spaceSongs: spaceSongsAdapter.setAll(
    spaceSongsAdapter.getInitialState(),
    mockSpaceSongs
  ),
  assignments: assignmentsAdapter.setAll(
    assignmentsAdapter.getInitialState(),
    mockAssignments
  ),
  availability: availabilityAdapter.setAll(
    availabilityAdapter.getInitialState(),
    mockAvailability
  ),
  rehearsalSessions: rehearsalSessionsAdapter.setAll(
    rehearsalSessionsAdapter.getInitialState(),
    mockRehearsalSessions
  ),
  activity: activityAdapter.setAll(
    activityAdapter.getInitialState(),
    mockActivity
  ),
  mutationStatus: "idle" as "idle" | "pending" | "succeeded" | "failed",
}

const planningSlice = createSlice({
  name: "planning",
  initialState,
  reducers: {
    sectionAdded(state, action: PayloadAction<Section>) {
      sectionsAdapter.addOne(state.sections, action.payload)
    },
    sectionUpdated(state, action: PayloadAction<Update<Section, string>>) {
      sectionsAdapter.updateOne(state.sections, action.payload)
    },
    spaceSongAdded(state, action: PayloadAction<SpaceSong>) {
      spaceSongsAdapter.addOne(state.spaceSongs, action.payload)
    },
    spaceSongUpdated(state, action: PayloadAction<Update<SpaceSong, string>>) {
      spaceSongsAdapter.updateOne(state.spaceSongs, action.payload)
    },
    spaceSongRemoved(state, action: PayloadAction<string>) {
      spaceSongsAdapter.removeOne(state.spaceSongs, action.payload)
    },
    assignmentAdded(state, action: PayloadAction<Assignment>) {
      assignmentsAdapter.addOne(state.assignments, action.payload)
    },
    assignmentUpdated(
      state,
      action: PayloadAction<Update<Assignment, string>>
    ) {
      assignmentsAdapter.updateOne(state.assignments, action.payload)
    },
    assignmentRemoved(state, action: PayloadAction<string>) {
      assignmentsAdapter.removeOne(state.assignments, action.payload)
    },
    availabilityAdded(state, action: PayloadAction<AvailabilitySlot>) {
      availabilityAdapter.addOne(state.availability, action.payload)
    },
    availabilityUpdated(
      state,
      action: PayloadAction<Update<AvailabilitySlot, string>>
    ) {
      availabilityAdapter.updateOne(state.availability, action.payload)
    },
    availabilityRemoved(state, action: PayloadAction<string>) {
      availabilityAdapter.removeOne(state.availability, action.payload)
    },
    rehearsalSessionAdded(state, action: PayloadAction<RehearsalSession>) {
      rehearsalSessionsAdapter.addOne(state.rehearsalSessions, action.payload)
    },
    rehearsalSessionUpdated(
      state,
      action: PayloadAction<Update<RehearsalSession, string>>
    ) {
      rehearsalSessionsAdapter.updateOne(
        state.rehearsalSessions,
        action.payload
      )
    },
    rehearsalSessionRemoved(state, action: PayloadAction<string>) {
      rehearsalSessionsAdapter.removeOne(
        state.rehearsalSessions,
        action.payload
      )
    },
    activityAdded(state, action: PayloadAction<Activity>) {
      activityAdapter.addOne(state.activity, action.payload)
    },
  },
})

export const {
  activityAdded,
  assignmentAdded,
  assignmentRemoved,
  assignmentUpdated,
  availabilityAdded,
  availabilityRemoved,
  availabilityUpdated,
  rehearsalSessionAdded,
  rehearsalSessionRemoved,
  rehearsalSessionUpdated,
  sectionAdded,
  sectionUpdated,
  spaceSongAdded,
  spaceSongRemoved,
  spaceSongUpdated,
} = planningSlice.actions
export const planningReducer = planningSlice.reducer
export const planningAdapters = {
  activity: activityAdapter,
  assignments: assignmentsAdapter,
  availability: availabilityAdapter,
  rehearsalSessions: rehearsalSessionsAdapter,
  sections: sectionsAdapter,
  spaceSongs: spaceSongsAdapter,
}
