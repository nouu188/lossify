import type { MusicalRole } from "@/domain/roles"
import type { SongStatus, SpaceStatus } from "@/domain/statuses"

export type EntityId = string
export type MockRole = "member" | "admin"

export interface Workspace {
  id: EntityId
  name: string
  slug: string
  description: string
}

export interface Space {
  id: EntityId
  workspaceId: EntityId
  name: string
  description: string
  eventDate: string
  venue: string
  status: SpaceStatus
  memberIds: EntityId[]
  coverImageUrl?: string
  createdAt: string
  updatedAt: string
}

export interface Section {
  id: EntityId
  spaceId: EntityId
  name: string
  order: number
}

export interface Song {
  id: EntityId
  workspaceId: EntityId
  title: string
  artist: string
  youtubeUrl?: string
  durationSeconds?: number
  defaultTone?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface RoleRequirement {
  id: EntityId
  role: MusicalRole
  label?: string
  note?: string
}

export interface SpaceSong {
  id: EntityId
  spaceId: EntityId
  songId: EntityId
  sectionId: EntityId
  order: number
  performanceTone?: string
  toneChange?: string
  arrangementNotes?: string
  /**
   * Chart, lyrics, or arrangement doc for this show's version of the song.
   * Held on the space song rather than the catalog song because two shows can
   * play the same song from different charts.
   */
  googleDocUrl?: string
  status: SongStatus
  requiredRoles: RoleRequirement[]
  submittedByMemberId: EntityId
  createdAt: string
  updatedAt: string
}

export type SongPickStatus = "open" | "selected"

export interface SongPick {
  id: EntityId
  spaceId: EntityId
  songId: EntityId
  performanceTone?: string
  toneChange?: string
  requiredRoles?: RoleRequirement[]
  status: SongPickStatus
  submittedByMemberId: EntityId
  createdAt: string
  updatedAt: string
}

export type MemberCategory = "vocalist" | "instrumentalist" | "performer"

export interface Member {
  id: EntityId
  workspaceId: EntityId
  name: string
  initials: string
  category: MemberCategory
  capabilities: MusicalRole[]
  isActive: boolean
  avatarUrl?: string
}

export type AssignmentState = "suggested" | "confirmed"

export interface Assignment {
  id: EntityId
  spaceSongId: EntityId
  roleRequirementId: EntityId
  role: MusicalRole
  memberId: EntityId
  state: AssignmentState
  note?: string
  createdByMemberId: EntityId
  createdAt: string
}

export interface AvailabilitySlot {
  id: EntityId
  spaceId: EntityId
  memberId: EntityId
  start: string
  end: string
  createdAt: string
}

export type RehearsalSessionState = "scheduled" | "confirmed"

export interface RehearsalSession {
  id: EntityId
  spaceId: EntityId
  spaceSongId: EntityId
  start: string
  end: string
  state: RehearsalSessionState
  createdByMemberId: EntityId
  createdAt: string
}

export interface Activity {
  id: EntityId
  spaceId: EntityId
  actorMemberId: EntityId
  type:
    | "space-created"
    | "song-added"
    | "song-updated"
    | "assignment-added"
    | "availability-added"
    | "session-scheduled"
  message: string
  createdAt: string
}
