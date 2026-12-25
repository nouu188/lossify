import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DAY, HOUR } from "@/contracts/logic"
import {
  anOverview,
  aRehearsal,
  aShow,
  at,
  NOW,
  person,
} from "@/lib/overview.fixture"
import { aMember, openClub } from "@/pages/club/club.fixture"
import { json } from "@/test/api"
import { inVietnamese, vi as vietnamese } from "@/test/languages"
import { marked, unmarked } from "@/test/marks"
import { en } from "@/test/setup-texts"
import { putTexts } from "@/texts"

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  inVietnamese()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const SHOW = aShow(5, {
  space: { name: "Tình Ca", venue: "Sân trường" },
  needPeople: 3,
  notRehearsed: 2,
  incomplete: 1,
  rehearsals: [aRehearsal(DAY + 10 * HOUR, ["An"])],
})
const OVERVIEW = anOverview([SHOW], { invited: 2, noParts: [person("An")] })
const PEOPLE = [
  aMember("Me", { role: "admin" }),
  aMember("An", { showIds: [SHOW.space.id] }),
  aMember("Bình", { capabilities: [] }),
  aMember("linh", { status: "invited", email: "linh@x.vn" }),
]
const CLUB = {
  id: "w",
  name: "Lossless",
  timezone: "Asia/Ho_Chi_Minh",
  parts: ["Vocals", "Bass"],
  invite: { code: "abc", expiresAt: at(14 * DAY), expired: false },
  showAdminsInvite: false,
  ask: null,
}
const AI = {
  configured: true,
  enabled: false,
  consentedAt: null,
  excluded: false,
}
const open = (path: string, club = CLUB) =>
  openClub("admin", path, {
    "/overview": () => json(OVERVIEW),
    "/spaces": () => json([SHOW.space]),
    "/workspaces/w": () => json(club),
    "/members": () => json(PEOPLE),
    "/ai": () => json(AI),
  })

describe("the club pages leave nothing in the code but names", () => {
  const data = [
    ...["Lossless", "Tình Ca", "Sân trường", "Vocals", "Bass", "Lossify AI"],
    ...["Me", "An", "Bình", "linh@x.vn"],
  ]
  it.each([
    ["/app/club", "Tình Ca"],
    ["/app/club/people", "Bình"],
    ["/app/club/settings", "Bass"],
  ])("%s", async (path, there) => {
    act(() => putTexts("vi", marked(vietnamese)))
    open(path)
    await screen.findAllByText(there)
    const left = unmarked(document.body).map((text) => text.replace(/^, /, ""))
    // The initials on a face, and the address of the invite link.
    const words = left.filter(
      (text) => !/^\p{Lu}{1,2}$/u.test(text) && !text.includes("/join/")
    )
    expect(words.filter((text) => !data.includes(text))).toEqual([])
  })
})

it("asks in the words of what is removed: a member, or an invitation", async () => {
  open("/app/club/people")
  const remove = async (name: string, button: string) => {
    fireEvent.click(
      await screen.findByRole("button", { name: `Thao tác khác cho ${name}` })
    )
    fireEvent.click(await screen.findByRole("menuitem", { name: button }))
    return screen.findByRole("dialog")
  }
  expect(await remove("Bình", "Đưa ra khỏi câu lạc bộ")).toHaveTextContent(
    /^Đưa Bình ra khỏi câu lạc bộ\?Bình cũng ra khỏi mọi chương trình\./
  )
  fireEvent.click(screen.getByRole("button", { name: "Giữ nguyên" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(await remove("linh@x.vn", "Thu hồi lời mời")).toHaveTextContent(
    /^Thu hồi lời mời dành cho linh@x\.vn\?/
  )
})

it("says what is wrong with a name, and says it again when the language changes", async () => {
  open("/app/club/settings")
  const field = await screen.findByRole("textbox", {
    name: "Giọng hát hoặc nhạc cụ mới",
  })
  fireEvent.change(field, { target: { value: "bass" } })
  fireEvent.submit(field.closest("form")!)
  expect(field).toHaveAccessibleDescription("bass đã có trong danh sách.")

  fireEvent.click(screen.getByRole("button", { name: "Đổi tên" }))
  const name = await screen.findByLabelText("Tên câu lạc bộ")
  fireEvent.change(name, { target: { value: "  " } })
  fireEvent.submit(name.closest("form")!)
  expect(await screen.findByText("Nhập tên câu lạc bộ")).toBeVisible()
  fireEvent.change(name, { target: { value: "x".repeat(81) } })
  expect(
    await screen.findByText("Tên câu lạc bộ dài tối đa 80 ký tự")
  ).toBeVisible()

  act(() => putTexts("en", en))
  expect(
    screen.getByText("The club name can be up to 80 characters")
  ).toBeVisible()
  expect(field).toHaveAccessibleDescription("bass is already in the list.")
})
