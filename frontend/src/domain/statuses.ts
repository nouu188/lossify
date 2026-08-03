export const SPACE_STATUSES = [
  "draft",
  "collecting-songs",
  "assigning-members",
  "ready",
  "completed",
] as const

export type SpaceStatus = (typeof SPACE_STATUSES)[number]

export const SPACE_STATUS_LABELS: Record<SpaceStatus, string> = {
  draft: "Draft",
  "collecting-songs": "Collecting Songs",
  "assigning-members": "Assigning Members",
  ready: "Ready",
  completed: "Completed",
}

export const SONG_STATUSES = [
  "draft",
  "submitted",
  "reviewed",
  "confirmed",
] as const

export type SongStatus = (typeof SONG_STATUSES)[number]

export const SONG_STATUS_LABELS: Record<SongStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  reviewed: "Reviewed",
  confirmed: "Confirmed",
}

export const SONG_PICK_STATUS_LABELS = {
  open: "Open to pick",
  selected: "In final songs",
} as const
