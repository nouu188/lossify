import { createContext, use } from "react"

import type { SpaceMemberDto } from "@/contracts/api"

interface Sheets {
  /** Takes somebody out of the show: at once if nothing depends on them, else in a sheet. Ends when that is decided. */
  remove: (person: SpaceMemberDto) => Promise<void>
  /** What they can play, filled in by a show admin. */
  chooseParts: (person: SpaceMemberDto) => void
}

export const PersonSheetsContext = createContext<Sheets | null>(null)

/** For the row of a person. Only inside `PersonSheets`. */
export function usePersonSheets(): Sheets {
  const sheets = use(PersonSheetsContext)
  if (!sheets) throw new Error("usePersonSheets needs PersonSheets around it")
  return sheets
}
