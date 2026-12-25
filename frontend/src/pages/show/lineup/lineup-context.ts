import type { ReactNode } from "react"

import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import type { LineupViewSection } from "@/pages/show/lineup/lineup-view"

/** What the list and the table both need from the page. */
export interface LineupContext {
  canManage: boolean
  /** The show has been played: nothing is missing anymore, and changes are only in the menus. */
  isOver: boolean
  /** Rows can be dragged right now (show admins, nothing filtered out). */
  canDrag: boolean
  /** Phones: rows show only a handle while the order is being changed. */
  arranging: boolean
  meId: string | null
  /** The lineup's songs. */
  songs: SongDto[]
  /** Columns someone opened to fill in: every song shows that it can still be cast there. */
  addedParts: string[]
  /** Closes a column, or removes its part from the songs. Missing: the reader can't, or the show is over. */
  removeColumn?: (column: string) => void
  members: SpaceMemberDto[]
  member: (id: string) => SpaceMemberDto | undefined
  songPath: (id: string) => string
  /** Opens the cast sheet, at this part if one is named. */
  chooseWhoPlays: (song: SongDto, part?: string) => void
  sectionHeader: (section: LineupViewSection) => ReactNode
  sectionMenu: (section: LineupViewSection) => ReactNode
  rowMenu: (song: SongDto) => ReactNode
}
