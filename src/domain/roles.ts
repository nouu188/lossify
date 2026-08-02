export const MUSICAL_ROLES = [
  "vocal",
  "supporting-vocal",
  "rap",
  "guitar",
  "lead-guitar",
  "guitar-2",
  "keyboard",
  "cajon",
  "bass",
] as const

export type MusicalRole = (typeof MUSICAL_ROLES)[number]

export const MUSICAL_ROLE_LABELS: Record<MusicalRole, string> = {
  vocal: "Vocal",
  "supporting-vocal": "Supporting Vocal",
  rap: "Rap",
  guitar: "Guitar",
  "lead-guitar": "Lead Guitar",
  "guitar-2": "Guitar 2",
  keyboard: "Keyboard",
  cajon: "Cajon",
  bass: "Bass",
}
