import type { SongDto, SpaceMemberDto } from "@/contracts/api"

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

export const AN = uuid(1)
export const NGOC = uuid(2)
export const VOCAL = { id: uuid(11), name: "Vocals", memberIds: [AN] }

export const MEMBERS: SpaceMemberDto[] = [
  {
    memberId: AN,
    name: "Minh An",
    avatarUrl: null,
    capabilities: ["Vocals"],
    partsBy: null,
    partsOpen: false,
    role: "member",
    isInvited: false,
  },
  {
    memberId: NGOC,
    name: "Mỹ Ngọc",
    avatarUrl: null,
    capabilities: ["Bass"],
    partsBy: null,
    partsOpen: false,
    role: "member",
    isInvited: false,
  },
]

/** A song for tests. */
export function makeSong(changes: Partial<SongDto> = {}): SongDto {
  return {
    id: uuid(21),
    spaceId: uuid(31),
    title: "Phố Không Em",
    artist: "Thái Đinh",
    recordingUrl: null,
    durationSec: null,
    cover: { ink: "jade", motif: "moon" },
    cues: [],
    chartUrl: null,
    recordingTone: null,
    tone: "D",
    toneChange: null,
    tempo: null,
    meter: null,
    notes: "",
    parts: [VOCAL],
    takes: [],
    proposedBy: null,
    updatedBy: null,
    version: 3,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...changes,
  }
}
