import type {
  Activity,
  Assignment,
  AssignmentState,
  AvailabilitySlot,
  RehearsalSession,
  SpaceSong,
} from "@/domain/models"
import type { MusicalRole } from "@/domain/roles"

const createdAt = "2026-07-24T10:00:00+07:00"
const updatedAt = "2026-08-01T20:00:00+07:00"

function requirements(spaceSongId: string, roles: MusicalRole[]) {
  return roles.map((role, index) => ({
    id: `${spaceSongId}-role-${index + 1}`,
    role,
  }))
}

function spaceSong(
  id: string,
  spaceId: string,
  songId: string,
  sectionId: string,
  order: number,
  roles: MusicalRole[],
  options: Partial<
    Pick<
      SpaceSong,
      | "performanceTone"
      | "toneChange"
      | "arrangementNotes"
      | "googleDocUrl"
      | "status"
      | "submittedByMemberId"
    >
  > = {}
): SpaceSong {
  return {
    id,
    spaceId,
    songId,
    sectionId,
    order,
    performanceTone: options.performanceTone,
    toneChange: options.toneChange,
    arrangementNotes: options.arrangementNotes,
    googleDocUrl: options.googleDocUrl,
    status: options.status ?? "submitted",
    requiredRoles: requirements(id, roles),
    submittedByMemberId: options.submittedByMemberId ?? "member-minh-an",
    createdAt,
    updatedAt,
  }
}

export const mockSpaceSongs: SpaceSong[] = [
  spaceSong(
    "space-song-01",
    "space-tinh-ca",
    "song-tinh-co",
    "section-tc-demo",
    1,
    ["vocal", "guitar", "keyboard"],
    {
      performanceTone: "C",
      status: "confirmed",
      googleDocUrl:
        "https://docs.google.com/document/d/1x9Jm2Qw7ZpLk4Nb8VcRt6YhGf3Ds5Aa0Bb1Cc2Dd3Ee/edit",
    }
  ),
  spaceSong(
    "space-song-02",
    "space-tinh-ca",
    "song-cho-anh-lang-thang",
    "section-tc-demo",
    2,
    ["vocal", "rap", "cajon"],
    {
      performanceTone: "Am",
      status: "reviewed",
      submittedByMemberId: "member-tam-le",
    }
  ),
  spaceSong(
    "space-song-03",
    "space-tinh-ca",
    "song-qua-lau",
    "section-tc-mixing",
    1,
    ["vocal", "guitar", "bass"],
    { status: "submitted", submittedByMemberId: "member-ha-thu" }
  ),
  spaceSong(
    "space-song-04",
    "space-tinh-ca",
    "song-dung-lam",
    "section-tc-mixing",
    2,
    ["vocal", "supporting-vocal", "guitar", "cajon"],
    { performanceTone: "G", status: "reviewed" }
  ),
  spaceSong(
    "space-song-05",
    "space-tinh-ca",
    "song-ve-an-com",
    "section-tc-giao-luu",
    1,
    ["rap", "guitar", "bass"],
    {
      performanceTone: "Dm",
      toneChange: "Cm",
      status: "submitted",
      submittedByMemberId: "member-duong",
    }
  ),
  spaceSong(
    "space-song-06",
    "space-tinh-ca",
    "song-giua-hoa-binh",
    "section-tc-giao-luu",
    2,
    ["vocal", "lead-guitar", "keyboard"],
    { arrangementNotes: "Start with a stripped-back first verse." }
  ),
  spaceSong(
    "space-song-07",
    "space-tinh-ca",
    "song-de-em-roi-xa",
    "section-tc-nhieu-song",
    1,
    ["vocal", "rap", "guitar", "cajon"],
    {
      performanceTone: "Em",
      status: "confirmed",
      submittedByMemberId: "member-tam-le",
    }
  ),
  spaceSong(
    "space-song-08",
    "space-tinh-ca",
    "song-nhung-ke-mong-mo",
    "section-tc-nhieu-song",
    2,
    ["vocal", "supporting-vocal", "keyboard"],
    { status: "draft", submittedByMemberId: "member-ngoc-han" }
  ),
  spaceSong(
    "space-song-09",
    "space-tinh-ca",
    "song-pho-khong-em",
    "section-tc-giao-luu",
    3,
    ["vocal", "guitar"],
    { performanceTone: "D", status: "confirmed" }
  ),
  spaceSong(
    "space-song-10",
    "space-tinh-ca",
    "song-giu-lay-lam-gi",
    "section-tc-mixing",
    3,
    ["vocal", "guitar", "bass"],
    { performanceTone: "A", status: "reviewed" }
  ),
  spaceSong(
    "space-song-11",
    "space-acoustic-night",
    "song-la-lung",
    "section-an-opening",
    1,
    ["vocal", "guitar", "cajon"],
    {
      performanceTone: "C",
      status: "confirmed",
      submittedByMemberId: "member-ha-thu",
    }
  ),
  spaceSong(
    "space-song-12",
    "space-acoustic-night",
    "song-buoc-qua-nhau",
    "section-an-opening",
    2,
    ["vocal", "guitar", "keyboard"],
    { performanceTone: "G", status: "reviewed" }
  ),
  spaceSong(
    "space-song-13",
    "space-acoustic-night",
    "song-co-em",
    "section-an-stories",
    1,
    ["vocal", "supporting-vocal", "keyboard"],
    { performanceTone: "F", status: "submitted" }
  ),
  spaceSong(
    "space-song-14",
    "space-acoustic-night",
    "song-nang-tho",
    "section-an-stories",
    2,
    ["vocal", "guitar", "cajon"],
    {
      performanceTone: "D",
      status: "submitted",
      submittedByMemberId: "member-ngoc-han",
    }
  ),
  spaceSong(
    "space-song-15",
    "space-acoustic-night",
    "song-thang-tu",
    "section-an-stories",
    3,
    ["vocal", "keyboard"],
    { performanceTone: "C", status: "draft" }
  ),
  spaceSong(
    "space-song-16",
    "space-welcome-freshmen",
    "song-tron-tim",
    "section-wf-welcome",
    1,
    ["rap", "vocal", "guitar", "bass"],
    { status: "submitted", submittedByMemberId: "member-duong" }
  ),
  spaceSong(
    "space-song-17",
    "space-welcome-freshmen",
    "song-mat-ket-noi",
    "section-wf-welcome",
    2,
    ["vocal", "supporting-vocal", "keyboard"],
    {
      performanceTone: "Bm",
      status: "draft",
      submittedByMemberId: "member-nguyen-ngan",
    }
  ),
  spaceSong(
    "space-song-18",
    "space-welcome-freshmen",
    "song-ngay-dau-tien",
    "section-wf-main",
    1,
    ["vocal", "supporting-vocal", "guitar", "cajon"],
    { performanceTone: "G", status: "reviewed" }
  ),
  spaceSong(
    "space-song-19",
    "space-welcome-freshmen",
    "song-di-de-tro-ve",
    "section-wf-main",
    2,
    ["vocal", "guitar", "bass"],
    { performanceTone: "Em", status: "submitted" }
  ),
  spaceSong(
    "space-song-20",
    "space-welcome-freshmen",
    "song-thanh-xuan",
    "section-wf-main",
    3,
    ["vocal", "rap", "supporting-vocal", "keyboard"],
    {
      performanceTone: "A",
      status: "draft",
      submittedByMemberId: "member-tam-le",
    }
  ),
].map((spaceSong, index, spaceSongs) => ({
  ...spaceSong,
  order:
    spaceSongs
      .slice(0, index)
      .filter((item) => item.spaceId === spaceSong.spaceId).length + 1,
}))

type AssignmentSeed = readonly [
  spaceSongId: string,
  roleIndex: number,
  memberId: string,
  state: AssignmentState,
]

const assignmentSeeds: AssignmentSeed[] = [
  ["space-song-01", 0, "member-minh-an", "confirmed"],
  ["space-song-01", 1, "member-anh", "confirmed"],
  ["space-song-02", 0, "member-ha-thu", "confirmed"],
  ["space-song-02", 1, "member-tam-le", "confirmed"],
  ["space-song-03", 0, "member-ly-anh", "suggested"],
  ["space-song-03", 1, "member-thanh", "confirmed"],
  ["space-song-04", 0, "member-minh-an", "confirmed"],
  ["space-song-04", 1, "member-ngoc-han", "suggested"],
  ["space-song-05", 0, "member-duong", "confirmed"],
  ["space-song-05", 1, "member-anh", "confirmed"],
  ["space-song-06", 0, "member-ha-thu", "suggested"],
  ["space-song-06", 1, "member-duc-duy", "confirmed"],
  ["space-song-07", 0, "member-ngoc-han", "confirmed"],
  ["space-song-07", 1, "member-tam-le", "confirmed"],
  ["space-song-08", 0, "member-ly-anh", "suggested"],
  ["space-song-08", 1, "member-my-ngoc", "suggested"],
  ["space-song-09", 0, "member-minh-an", "confirmed"],
  ["space-song-09", 1, "member-thanh", "confirmed"],
  ["space-song-10", 0, "member-ha-thu", "confirmed"],
  ["space-song-10", 1, "member-anh", "confirmed"],
  ["space-song-11", 0, "member-ha-thu", "confirmed"],
  ["space-song-11", 1, "member-thanh", "confirmed"],
  ["space-song-12", 0, "member-minh-an", "confirmed"],
  ["space-song-12", 1, "member-thanh", "suggested"],
  ["space-song-13", 0, "member-ngoc-han", "confirmed"],
  ["space-song-13", 1, "member-my-ngoc", "suggested"],
  ["space-song-14", 0, "member-ha-thu", "confirmed"],
  ["space-song-14", 1, "member-thanh", "confirmed"],
  ["space-song-15", 0, "member-minh-an", "suggested"],
  ["space-song-15", 1, "member-anh-nhat", "confirmed"],
  ["space-song-16", 0, "member-duong", "confirmed"],
  ["space-song-16", 1, "member-tam-le", "suggested"],
  ["space-song-17", 0, "member-nguyen-ngan", "suggested"],
  ["space-song-17", 1, "member-my-ngoc", "suggested"],
  ["space-song-18", 0, "member-nguyen-ngan", "confirmed"],
  ["space-song-18", 1, "member-my-ngoc", "confirmed"],
  ["space-song-19", 0, "member-minh-an", "suggested"],
  ["space-song-19", 1, "member-duc-duy", "confirmed"],
  ["space-song-20", 0, "member-tam-le", "suggested"],
  ["space-song-20", 1, "member-duong", "confirmed"],
]

const spaceSongById = new Map(mockSpaceSongs.map((item) => [item.id, item]))

export const mockAssignments: Assignment[] = assignmentSeeds.map(
  ([spaceSongId, roleIndex, memberId, state], index) => {
    const plannedSong = spaceSongById.get(spaceSongId)
    const requirement = plannedSong?.requiredRoles[roleIndex]

    if (!requirement) {
      throw new Error(`Invalid mock assignment requirement for ${spaceSongId}`)
    }

    return {
      id: `assignment-${String(index + 1).padStart(2, "0")}`,
      spaceSongId,
      roleRequirementId: requirement.id,
      role: requirement.role,
      memberId,
      state,
      createdByMemberId: state === "confirmed" ? "member-anh" : memberId,
      createdAt,
    }
  }
)

const slot = (
  id: string,
  memberId: string,
  date: string,
  start: string,
  end: string
): AvailabilitySlot => ({
  id,
  spaceId: "space-tinh-ca",
  memberId,
  start: `${date}T${start}:00+07:00`,
  end: `${date}T${end}:00+07:00`,
  createdAt,
})

export const mockAvailability: AvailabilitySlot[] = [
  slot("availability-01", "member-minh-an", "2026-08-11", "18:00", "22:00"),
  slot("availability-02", "member-minh-an", "2026-08-13", "18:00", "22:00"),
  slot("availability-03", "member-minh-an", "2026-08-16", "14:00", "18:00"),
  slot("availability-04", "member-anh", "2026-08-11", "19:00", "22:00"),
  slot("availability-05", "member-anh", "2026-08-13", "18:00", "21:00"),
  slot("availability-06", "member-anh", "2026-08-15", "18:00", "22:00"),
  slot("availability-07", "member-ha-thu", "2026-08-11", "18:30", "22:00"),
  slot("availability-08", "member-ha-thu", "2026-08-13", "19:00", "22:00"),
  slot("availability-09", "member-ha-thu", "2026-08-16", "14:00", "17:00"),
  slot("availability-10", "member-tam-le", "2026-08-11", "19:00", "21:30"),
  slot("availability-11", "member-tam-le", "2026-08-12", "18:00", "21:00"),
  slot("availability-12", "member-thanh", "2026-08-11", "18:00", "21:30"),
  slot("availability-13", "member-thanh", "2026-08-14", "18:30", "22:00"),
  slot("availability-14", "member-duong", "2026-08-12", "18:00", "21:00"),
  slot("availability-15", "member-duong", "2026-08-15", "18:00", "22:00"),
]

export const mockRehearsalSessions: RehearsalSession[] = [
  {
    id: "session-01",
    spaceId: "space-tinh-ca",
    spaceSongId: "space-song-01",
    start: "2026-08-11T19:00:00+07:00",
    end: "2026-08-11T21:00:00+07:00",
    state: "confirmed",
    createdByMemberId: "member-anh",
    createdAt: updatedAt,
  },
  {
    id: "session-02",
    spaceId: "space-tinh-ca",
    spaceSongId: "space-song-04",
    start: "2026-08-13T19:00:00+07:00",
    end: "2026-08-13T21:00:00+07:00",
    state: "scheduled",
    createdByMemberId: "member-anh",
    createdAt: updatedAt,
  },
  {
    id: "session-03",
    spaceId: "space-tinh-ca",
    spaceSongId: "space-song-09",
    start: "2026-08-15T18:30:00+07:00",
    end: "2026-08-15T20:30:00+07:00",
    state: "scheduled",
    createdByMemberId: "member-anh",
    createdAt: updatedAt,
  },
]

export const mockActivity: Activity[] = [
  {
    id: "activity-1",
    spaceId: "space-tinh-ca",
    actorMemberId: "member-anh",
    type: "assignment-added",
    message: "Confirmed guitar for Tình Cờ.",
    createdAt: "2026-08-01T20:30:00+07:00",
  },
  {
    id: "activity-2",
    spaceId: "space-tinh-ca",
    actorMemberId: "member-ngoc-han",
    type: "song-added",
    message: "Submitted Những Kẻ Mộng Mơ.",
    createdAt: "2026-08-01T18:15:00+07:00",
  },
  {
    id: "activity-3",
    spaceId: "space-acoustic-night",
    actorMemberId: "member-ha-thu",
    type: "song-updated",
    message: "Updated the performance tone for Nàng Thơ.",
    createdAt: "2026-07-31T21:10:00+07:00",
  },
  {
    id: "activity-4",
    spaceId: "space-welcome-freshmen",
    actorMemberId: "member-duong",
    type: "song-added",
    message: "Submitted Trốn Tìm.",
    createdAt: "2026-07-30T16:45:00+07:00",
  },
]
