import { combineReducers } from "@reduxjs/toolkit"

import { membersReducer } from "@/features/members/members-slice"
import { pickingReducer } from "@/features/song-picking/picking-slice"
import { planningReducer } from "@/features/space-planning/planning-slice"
import { catalogReducer } from "@/features/song-catalog/catalog-slice"
import { spacesReducer } from "@/features/spaces/spaces-slice"
import { sessionReducer } from "@/features/session/session-slice"
import { uiPreferencesReducer } from "@/features/ui-preferences/ui-preferences-slice"
import { workspaceReducer } from "@/features/workspace/workspace-slice"

export const rootReducer = combineReducers({
  session: sessionReducer,
  workspace: workspaceReducer,
  spaces: spacesReducer,
  catalog: catalogReducer,
  members: membersReducer,
  picking: pickingReducer,
  planning: planningReducer,
  uiPreferences: uiPreferencesReducer,
})

export type RootState = ReturnType<typeof rootReducer>
