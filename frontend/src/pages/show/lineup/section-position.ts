import type { LineupSection } from "@/contracts/api"

/** 1-based position of a song inside its own section (what a person counts), or 0 when it is not there. */
export function sectionPosition(
  lineup: LineupSection[],
  songId: string,
  sectionId: string
): number {
  const section = lineup.find((s) => s.id === sectionId)
  const index = section ? section.songIds.indexOf(songId) : -1
  return index === -1 ? 0 : index + 1
}
