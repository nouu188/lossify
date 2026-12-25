import { describe, expect, it } from "vitest"

import type { ClubEventDto } from "@/contracts/api"
import { FORMER_MEMBER } from "@/contracts/constants"
import { createFormatter } from "@/lib/format"
import { historyEntry, type Piece } from "@/pages/club/history/history-sentence"
import { vi } from "@/test/languages"

const format = createFormatter(vi.core.dates, "Asia/Ho_Chi_Minh")
const entry = (event: Partial<ClubEventDto>) =>
  historyEntry(
    vi.club.history,
    {
      id: "1",
      at: "2026-12-22T12:00:00.000Z",
      kind: "club-started",
      actorName: "Hà Thu",
      actorIsYou: false,
      subject: "Tình Ca",
      spaceId: "s1",
      showName: "Tình Ca",
      changes: [],
      count: 3,
      via: null,
      ...event,
    },
    format
  )
const plain = (pieces: Piece[]) =>
  pieces
    .map((piece) => (typeof piece === "string" ? piece : piece.name))
    .join("")
    .replaceAll("\u00a0", " ")
const say = (event: Partial<ClubEventDto>) => plain(entry(event).sentence)
const lines = (event: Partial<ClubEventDto>) => entry(event).details.map(plain)

describe("the history in Vietnamese", () => {
  it.each<[Partial<ClubEventDto>, string]>([
    [{ kind: "members-added" }, "Hà Thu mời 3 người bằng email"],
    [
      { kind: "members-added", actorName: FORMER_MEMBER },
      "Một thành viên cũ mời 3 người bằng email",
    ],
    [
      { kind: "member-removed", subject: "Minh An" },
      "Hà Thu đưa Minh An ra khỏi câu lạc bộ",
    ],
    [
      { kind: "member-removed", subject: null },
      "Hà Thu đưa một người ra khỏi câu lạc bộ",
    ],
    [{ kind: "invite-off", actorIsYou: true }, "Bạn tắt link mời"],
    [
      { kind: "member-joined", via: "request", subject: "Minh An" },
      "Hà Thu tham gia câu lạc bộ, Minh An duyệt",
    ],
    [
      { kind: "member-joined", via: "request", subject: null },
      "Hà Thu tham gia sau khi được duyệt",
    ],
    [{ kind: "requests-declined" }, "Hà Thu từ chối 3 đăng ký"],
    [{ kind: "ask-link-reset", actorIsYou: true }, "Bạn đổi link đăng ký"],
    [
      { kind: "show-admin-removed", subject: "Minh An" },
      "Hà Thu gỡ quyền phụ trách của Minh An ở Tình Ca",
    ],
    [{ kind: "pictures-added" }, "Hà Thu thêm ảnh vào Tình Ca"],
    [{ kind: "pictures-removed", actorIsYou: true }, "Bạn bỏ ảnh khỏi Tình Ca"],
    [{ kind: "sort-started" }, "Hà Thu nhờ mọi người lọc ảnh của Tình Ca"],
    [{ kind: "sort-removed" }, "Hà Thu bỏ kết quả lọc ảnh của Tình Ca"],
    [
      { kind: "members-pictures-off" },
      "Hà Thu chỉ để người phụ trách thêm ảnh hậu trường",
    ],
    [
      {
        kind: "show-changed",
        changes: [
          {
            field: "date",
            before: "2027-01-12T12:30:00Z",
            after: "2027-01-13T12:30:00Z",
          },
        ],
      },
      "Hà Thu dời Tình Ca từ T3 12/1 sang T4 13/1",
    ],
    [
      {
        kind: "show-changed",
        changes: [
          {
            field: "date",
            before: "2026-12-29T12:30:00Z",
            after: "2027-01-13T12:30:00Z",
          },
        ],
      },
      "Hà Thu dời Tình Ca từ T3 29/12/2026 sang T4 13/1/2027",
    ],
  ])("%#: %s", (event, sentence) => {
    expect(say(event)).toBe(sentence)
  })

  it("gives a side that was empty a sentence of its own", () => {
    const venue = (before: string, after: string) =>
      lines({
        kind: "show-changed",
        changes: [
          { field: "name", before: "Tình Xa", after: "Tình Ca" },
          { field: "venue", before, after },
        ],
      })[1]
    expect(venue("Sân A", "Sân B")).toBe("Địa điểm: từ Sân A sang Sân B")
    expect(venue("", "Sân B")).toBe("Địa điểm: Sân B, trước đó chưa có")
    expect(venue("Sân A", "")).toBe("Địa điểm: đã bỏ, trước đó là Sân A")
  })
})
