import type { SongPick } from "@/domain/models"
import { mockSongs } from "@/mocks/songs"

const memberIds = [
  "member-minh-an",
  "member-ha-thu",
  "member-tam-le",
  "member-thanh",
  "member-duong",
  "member-ngoc-han",
  "member-anh",
]

export const mockSongPicks: SongPick[] = mockSongs.map((song, index) => {
  const status = index < 10 ? "selected" : "open"

  return {
    id: `song-pick-${String(index + 1).padStart(2, "0")}`,
    spaceId: "space-tinh-ca",
    songId: song.id,
    performanceTone: song.defaultTone,
    status,
    submittedByMemberId:
      memberIds[index % memberIds.length] ?? "member-minh-an",
    createdAt: "2026-07-22T10:00:00+07:00",
    updatedAt: "2026-08-01T20:00:00+07:00",
  }
})
