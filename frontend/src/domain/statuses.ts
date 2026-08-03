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

/**
 * Status appearance lives here so every surface renders the same state the same
 * way. Color never carries the meaning on its own — each badge also shows its
 * label from the maps above.
 */
export type StatusVariant =
  "outline" | "secondary" | "info" | "warning" | "success" | "brand"

export const SPACE_STATUS_VARIANTS: Record<SpaceStatus, StatusVariant> = {
  draft: "outline",
  "collecting-songs": "info",
  "assigning-members": "warning",
  ready: "brand",
  completed: "success",
}

export const SONG_STATUS_VARIANTS: Record<SongStatus, StatusVariant> = {
  draft: "outline",
  submitted: "info",
  reviewed: "warning",
  confirmed: "success",
}

export const SONG_PICK_STATUS_VARIANTS = {
  open: "info",
  selected: "success",
} as const satisfies Record<keyof typeof SONG_PICK_STATUS_LABELS, StatusVariant>

/**
 * Spectrum stop used by the rail on a space card, so a space's accent tracks
 * how far along it is rather than being a fixed brand stripe.
 */
export const SPACE_STATUS_RAIL: Record<SpaceStatus, string> = {
  draft: "var(--muted-foreground)",
  "collecting-songs": "var(--spectrum-5)",
  "assigning-members": "var(--spectrum-3)",
  ready: "var(--brand)",
  completed: "var(--spectrum-7)",
}
