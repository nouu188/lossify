import { act, cleanup, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import type { PictureSortDto, SpaceSummaryDto } from "@/contracts/api"
import { aShow, NOW } from "@/lib/overview.fixture"
import { aPicture, noBackstage } from "@/pages/show/pictures/backstage.fixture"
import { anAlbum, aSort } from "@/pages/show/pictures/pictures.fixture"
import ShowsPage from "@/pages/shows/shows-page"
import { json, stubApi } from "@/test/api"
import { inVietnamese, vi as vietnamese } from "@/test/languages"
import { marked, unmarked } from "@/test/marks"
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

function open(
  role: "admin" | "member",
  shows: SpaceSummaryDto[],
  /** The shows that have pictures. */
  withPictures: string[] = [],
  sort: PictureSortDto | null = null,
  /** The shows with a backstage picture. */
  withBackstage: string[] = []
) {
  store.dispatch(api.util.resetApiState())
  const membership = {
    memberId: "me",
    workspaceId: "w",
    workspaceName: "Lossless",
    timezone: "Asia/Ho_Chi_Minh",
    capabilities: [],
    parts: [],
    partsBy: null,
    role,
    managesShows: false,
    seesMembers: false,
    canInvite: false,
  }
  const requests = stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/me")
      return json({
        user: { id: "u", name: "Me", email: "me@x.org", avatarUrl: null },
        memberships: [membership],
      })
    if (pathname.endsWith("/pictures/sort")) return json({ sort })
    if (pathname.endsWith("/backstage"))
      return json({
        ...noBackstage,
        pictures: withBackstage.some((id) => pathname.includes(`/${id}/`))
          ? [aPicture("a", 60)]
          : [],
      })
    const [, ofShow] = /spaces\/(.*)\/pictures$/.exec(pathname) ?? []
    return json(
      ofShow
        ? {
            albums: withPictures.includes(ofShow) ? [anAlbum()] : [],
            listsFolders: false,
          }
        : shows
    )
  })
  render(
    <Provider store={store}>
      <MemoryRouter>
        <ShowsPage />
      </MemoryRouter>
    </Provider>
  )
  /** Whose pictures were asked for. */
  return () =>
    requests.flatMap(
      ({ url }) => /spaces\/(.*)\/pictures$/.exec(url)?.[1] ?? []
    )
}
const ahead = aShow(5, { space: { name: "Tình Ca", venue: "Sân trường" } })
const over = aShow(-30, { space: { name: "Đêm nhạc", venue: "Thư viện" } })

it("leaves nothing in the code but the names of the shows and their places", async () => {
  act(() => putTexts("vi", marked(vietnamese)))
  open("admin", [ahead.space, over.space])
  await screen.findAllByText("Tình Ca")
  const left = unmarked(document.body).map((text) => text.replace(/^, /, ""))
  expect(left.sort()).toEqual(
    ["Tình Ca", "Sân trường", "Đêm nhạc", "Thư viện"].sort()
  )
})

it("tells a club admin and a member apart when nothing is there", async () => {
  open("admin", [])
  expect(await screen.findByText("Chưa có chương trình nào")).toBeVisible()
  cleanup()
  open("member", [])
  expect(
    await screen.findByText("Bạn chưa tham gia chương trình nào")
  ).toBeVisible()
  cleanup()
  open("member", [over.space])
  expect(
    await screen.findByText("Bạn chưa có chương trình nào sắp tới.")
  ).toBeVisible()
  expect(screen.getByRole("heading", { name: "Đã diễn" })).toBeVisible()
})

describe("the way to the pictures of the last show", () => {
  const link = () => screen.queryByRole("link", { name: /^Xem ảnh/ })
  const past = (days: number) =>
    aShow(-days, { space: { name: `Đêm ${days}` } }).space
  const all = ["in--3", "in--9", "in--14", "in--15"]

  it("is there for 14 days, and only for the newest one", async () => {
    const asked = open("member", [ahead.space, past(3), past(9)], all)
    expect(
      await screen.findByRole("link", { name: "Xem ảnh của “Đêm 3”" })
    ).toHaveAttribute("href", "/app/shows/in--3/pictures")
    expect(screen.getAllByRole("link", { name: /^Xem ảnh/ })).toHaveLength(1)
    expect(asked()).toEqual(["in--3"])
    cleanup()
    open("member", [ahead.space, past(14)], all)
    expect(await screen.findByRole("link", { name: /^Xem ảnh/ })).toBeVisible()
  })

  it("leads to sorting them for as long as some are left", async () => {
    open("member", [ahead.space, past(3)], all, aSort())
    const sorting = await screen.findByRole("link", {
      name: "Lọc ảnh của “Đêm 3”",
    })
    expect(sorting).toHaveAttribute("href", "/app/shows/in--3/pictures/sort")
    expect(sorting).toHaveTextContent("Lọc ảnh")
    expect(link()).toBeNull()
  })

  it("is there too when the show has only backstage pictures", async () => {
    open("member", [ahead.space, past(3)], [], null, ["in--3"])
    expect(
      await screen.findByRole("link", { name: "Xem ảnh của “Đêm 3”" })
    ).toHaveAttribute("href", "/app/shows/in--3/pictures")
  })

  it("is not there without pictures, and nobody asks for old ones", async () => {
    const asked = open("member", [ahead.space, past(3)])
    await screen.findByText("Đêm 3")
    await vi.waitFor(() => expect(asked()).toEqual(["in--3"]))
    await act(async () => {})
    expect(link()).toBeNull()
    cleanup()
    const askedLater = open("member", [ahead.space, past(15)], all)
    await screen.findByText("Đêm 15")
    expect(link()).toBeNull()
    expect(askedLater()).toEqual([])
  })
})
