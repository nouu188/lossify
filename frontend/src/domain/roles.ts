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

export type RoleFamily = "voice" | "strings" | "keys" | "percussion"

export const MUSICAL_ROLE_FAMILIES: Record<MusicalRole, RoleFamily> = {
  vocal: "voice",
  "supporting-vocal": "voice",
  rap: "voice",
  guitar: "strings",
  "lead-guitar": "strings",
  "guitar-2": "strings",
  bass: "strings",
  keyboard: "keys",
  cajon: "percussion",
}

/**
 * Spectrum stop per role, so a lineup can be read as instrumentation at a
 * glance. Related instruments sit on neighbouring hues: voices sweep the warm
 * end, strings the green-to-cyan end.
 *
 * `guitar` and `guitar-2` deliberately share a color. They are the same
 * instrument in different parts, and the label distinguishes them.
 */
export const MUSICAL_ROLE_COLORS: Record<MusicalRole, string> = {
  vocal: "var(--spectrum-4)",
  "supporting-vocal": "var(--spectrum-1)",
  rap: "var(--spectrum-6)",
  guitar: "var(--spectrum-7)",
  "guitar-2": "var(--spectrum-7)",
  "lead-guitar": "var(--spectrum-2)",
  bass: "var(--spectrum-5)",
  keyboard: "var(--spectrum-8)",
  cajon: "var(--spectrum-3)",
}
