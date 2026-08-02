import type { Section, Space } from "@/domain/models"

const workspaceId = "workspace-lossless"

export const mockSpaces: Space[] = [
  {
    id: "space-tinh-ca",
    workspaceId,
    name: "Lossless Tình Ca Tình Ta",
    description:
      "A warm, story-led showcase built around modern Vietnamese love songs.",
    eventDate: "2026-09-26T19:30:00+07:00",
    venue: "Hanoi Creative City",
    status: "assigning-members",
    memberIds: [
      "member-anh",
      "member-minh-an",
      "member-minh-duc",
      "member-ha-thu",
      "member-huong",
      "member-tam-le",
      "member-thanh",
      "member-thang",
      "member-ly-anh",
      "member-duong",
      "member-duc-duy",
      "member-hoai-nam",
      "member-ngoc-han",
    ],
    createdAt: "2026-07-10T09:00:00+07:00",
    updatedAt: "2026-08-01T21:15:00+07:00",
  },
  {
    id: "space-acoustic-night",
    workspaceId,
    name: "Acoustic Night",
    description:
      "A compact acoustic set focused on vocals, guitar, keyboard, and cajon.",
    eventDate: "2026-10-17T20:00:00+07:00",
    venue: "Lossless Club Room",
    status: "collecting-songs",
    memberIds: [
      "member-minh-an",
      "member-ha-thu",
      "member-thanh",
      "member-thang",
      "member-ngoc-han",
      "member-anh-nhat",
      "member-my-ngoc",
    ],
    createdAt: "2026-07-20T14:30:00+07:00",
    updatedAt: "2026-07-31T18:40:00+07:00",
  },
  {
    id: "space-welcome-freshmen",
    workspaceId,
    name: "Welcome Freshmen Show",
    description:
      "An energetic welcome production combining band, rap, and vocal performances.",
    eventDate: "2026-11-07T18:30:00+07:00",
    venue: "University Main Hall",
    status: "draft",
    memberIds: [
      "member-anh",
      "member-minh-duc",
      "member-tam-le",
      "member-duong",
      "member-duc-duy",
      "member-hoai-nam",
      "member-nguyen-ngan",
      "member-my-ngoc",
      "member-anh-nhat",
    ],
    createdAt: "2026-07-28T10:00:00+07:00",
    updatedAt: "2026-07-30T16:20:00+07:00",
  },
]

export const mockSections: Section[] = [
  {
    id: "section-tc-demo",
    spaceId: "space-tinh-ca",
    name: "Demo",
    order: 1,
  },
  {
    id: "section-tc-mixing",
    spaceId: "space-tinh-ca",
    name: "Mixing",
    order: 2,
  },
  {
    id: "section-tc-giao-luu",
    spaceId: "space-tinh-ca",
    name: "Giao lưu",
    order: 3,
  },
  {
    id: "section-tc-nhieu-song",
    spaceId: "space-tinh-ca",
    name: "Nhiễu sóng",
    order: 4,
  },
  {
    id: "section-an-opening",
    spaceId: "space-acoustic-night",
    name: "Opening",
    order: 1,
  },
  {
    id: "section-an-stories",
    spaceId: "space-acoustic-night",
    name: "Stories",
    order: 2,
  },
  {
    id: "section-wf-welcome",
    spaceId: "space-welcome-freshmen",
    name: "Welcome",
    order: 1,
  },
  {
    id: "section-wf-main",
    spaceId: "space-welcome-freshmen",
    name: "Main Stage",
    order: 2,
  },
]
