import {
  AudioWaveform,
  Drum,
  Guitar,
  Mic2,
  MicVocal,
  Piano,
  Speech,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"

import type { MusicalRole } from "@/domain/roles"

/**
 * Instrument icons. The three guitar parts share the guitar icon on purpose:
 * they are the same instrument, and the label plus the role color separate
 * them. Bass gets the waveform because lucide has no bass guitar and a low
 * wave reads closer than a second guitar silhouette.
 */
export const MUSICAL_ROLE_ICONS: Record<MusicalRole, LucideIcon> = {
  vocal: MicVocal,
  "supporting-vocal": Mic2,
  rap: Speech,
  guitar: Guitar,
  "lead-guitar": Guitar,
  "guitar-2": Guitar,
  bass: AudioWaveform,
  keyboard: Piano,
  cajon: Drum,
}
