import type { RootState } from "@/app/root-reducer"

const STORAGE_KEY = "Lossify.demo.v1"
const SCHEMA_VERSION = 4

type PersistedSlices = Pick<
  RootState,
  | "session"
  | "workspace"
  | "spaces"
  | "catalog"
  | "members"
  | "picking"
  | "planning"
  | "uiPreferences"
>

interface PersistedEnvelope {
  version: number
  state: Partial<PersistedSlices>
}

function canUseStorage() {
  return typeof window !== "undefined" && "localStorage" in window
}

export function loadPersistedState(defaultState: RootState): RootState {
  if (!canUseStorage()) {
    return defaultState
  }

  try {
    const storedValue = window.localStorage.getItem(STORAGE_KEY)
    if (!storedValue) {
      return defaultState
    }

    const parsed = JSON.parse(storedValue) as PersistedEnvelope
    if (parsed.version !== SCHEMA_VERSION || !parsed.state) {
      return defaultState
    }

    return { ...defaultState, ...parsed.state }
  } catch {
    return defaultState
  }
}

export function savePersistedState(state: RootState) {
  if (!canUseStorage()) {
    return
  }

  const envelope: PersistedEnvelope = {
    version: SCHEMA_VERSION,
    state: {
      session: state.session,
      workspace: state.workspace,
      spaces: state.spaces,
      catalog: state.catalog,
      members: state.members,
      picking: state.picking,
      planning: state.planning,
      uiPreferences: state.uiPreferences,
    },
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope))
  } catch {
    // The prototype remains usable when browser storage is unavailable.
  }
}

export function resetDemoState() {
  if (canUseStorage()) {
    window.localStorage.removeItem(STORAGE_KEY)
  }
}
