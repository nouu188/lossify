import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { Provider } from "react-redux"
import {
  createMemoryRouter,
  MemoryRouter,
  RouterProvider,
} from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { authApi } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import { ThemeProvider } from "@/components/theme-provider"
import type { MeDto } from "@/contracts/api"
import { DAY } from "@/contracts/logic"
import { CommandPalette } from "@/layouts/command-palette"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"
import { marked, unmarked } from "@/test/marks"
import { en } from "@/test/setup-texts"
import { putTexts } from "@/texts"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("says that nothing matches only once the server has answered", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  const searches: ((response: Response) => void)[] = []
  stubApi((request) =>
    request.url.includes("/songs/search")
      ? new Promise<Response>((resolve) => searches.push(resolve))
      : json([])
  )
  const me = {
    user: { id: "u", name: "Tam", email: "t@t", avatarUrl: null },
    memberships: [{ workspaceId: "w" }],
  }
  await store.dispatch(
    authApi.util.upsertQueryData("getMe", undefined, me as unknown as MeDto)
  )
  render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter>
          <CommandPalette open onOpenChange={() => undefined} />
        </MemoryRouter>
      </ThemeProvider>
    </Provider>
  )
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "pho khong em" },
  })
  expect(await screen.findByText("Searching…")).toBeInTheDocument()
  await vi.waitFor(() => expect(searches).toHaveLength(1))
  expect(screen.getByText("Searching…")).toBeInTheDocument()
  searches[0](json({ club: [], catalog: [] }))
  expect(
    await screen.findByText(/^Nothing matches “pho khong em”\./)
  ).toBeInTheDocument()
})

it("finds the tabs of the club this person can open", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  stubApi(() => json([]))
  const me = {
    user: { id: "u", name: "Tam", email: "t@t", avatarUrl: null },
    memberships: [
      {
        workspaceId: "w",
        role: "member",
        managesShows: true,
        seesMembers: true,
        canInvite: false,
      },
    ],
  }
  await store.dispatch(
    authApi.util.upsertQueryData("getMe", undefined, me as unknown as MeDto)
  )
  render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter>
          <CommandPalette open onOpenChange={() => undefined} />
        </MemoryRouter>
      </ThemeProvider>
    </Provider>
  )
  const names = () =>
    screen.getAllByRole("option").map((option) => option.textContent)
  expect(names()).not.toContain("Club people")
  expect(names()).not.toContain("Invite people")
  expect(names()).not.toContain("Write a post")
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "club" } })
  expect(names()).toEqual([
    "Club",
    "Club overview",
    "Club people",
    "Club charts",
  ])
})

describe("people", () => {
  const show = (id: string, days: number) => ({
    id,
    name: `Show ${id}`,
    venue: "Main Hall",
    cover: { ink: "jade", motif: "moon" },
    eventAt: new Date(Date.now() + days * DAY).toISOString(),
  })
  const SHOWS = [show("a", 9), show("b", 20), show("over", -2)]

  /** `answers`: the end of an address and what the server says to it. */
  async function open(managesShows: boolean, answers: Record<string, unknown>) {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    store.dispatch(api.util.resetApiState())
    const requests = stubApi((request) => {
      const { pathname } = new URL(request.url)
      const key = Object.keys(answers).find((end) => pathname.endsWith(end))
      return json(
        key
          ? answers[key]
          : pathname.endsWith("/workspaces/w/spaces")
            ? SHOWS
            : []
      )
    })
    const me = {
      user: { id: "u", name: "Tam", email: "t@t", avatarUrl: null },
      memberships: [
        { workspaceId: "w", managesShows, seesMembers: managesShows },
      ],
    }
    await store.dispatch(
      authApi.util.upsertQueryData("getMe", undefined, me as unknown as MeDto)
    )
    const router = createMemoryRouter([
      {
        path: "*",
        element: <CommandPalette open onOpenChange={() => undefined} />,
      },
    ])
    render(
      <Provider store={store}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </Provider>
    )
    expect(screen.queryByText("People")).toBeNull()
    // One letter: songs are not searched yet, people are here already.
    fireEvent.change(
      screen.getByRole("combobox", {
        name: "Search people, shows, songs and pages",
      }),
      { target: { value: "a" } }
    )
    return {
      router,
      lists: () =>
        requests
          .map((r) => new URL(r.url).pathname)
          .filter((path) => path.endsWith("/members")),
    }
  }
  const address = (router: ReturnType<typeof createMemoryRouter>) =>
    decodeURIComponent(router.createHref(router.state.location))
  const names = () =>
    within(screen.getByRole("group", { name: "People" }))
      .getAllByRole("option")
      .map((option) => option.textContent)
  const pick = (name: RegExp) =>
    fireEvent.click(screen.getByRole("option", { name }))

  it("are everybody in the club for whoever runs a show, each once with their next shows", async () => {
    const listed = (name: string, showIds: string[]) => ({
      id: name,
      name,
      avatarUrl: null,
      showIds,
    })
    const { router, lists } = await open(true, {
      "/workspaces/w/members": [
        listed("Lan Phạm", []),
        listed("Ánh Nguyễn", ["b", "a"]),
      ],
    })
    // Whose name starts with it comes first.
    await vi.waitFor(() =>
      expect(names()).toEqual([
        expect.stringMatching(/Ánh NguyễnShow a, Show b$/),
        expect.stringMatching(/Lan Phạm$/),
      ])
    )
    expect(lists()).toEqual(["/api/workspaces/w/members"])
    pick(/Ánh/)
    expect(address(router)).toBe("/app/shows/a/people?person=Ánh Nguyễn")
    pick(/Lan/)
    expect(address(router)).toBe("/app/club/people?find=Lan Phạm#members")
  })

  it("are those of their own shows for everybody else, also of one that is over", async () => {
    const person = (name: string) => ({
      memberId: name,
      name,
      avatarUrl: null,
    })
    const { router, lists } = await open(false, {
      "/spaces/a/members": [person("Ánh Nguyễn")],
      "/spaces/over/members": [person("Ánh Nguyễn"), person("Lan Phạm")],
    })
    await vi.waitFor(() =>
      expect(names()).toEqual([
        expect.stringMatching(/Ánh NguyễnShow a, Show over$/),
        expect.stringMatching(/Lan PhạmShow over$/),
      ])
    )
    expect(lists()).toEqual(
      ["a", "b", "over"].map((id) => `/api/spaces/${id}/members`)
    )
    pick(/Lan/)
    expect(router.state.location.pathname).toBe("/app/shows/over/people")
  })
})

describe("in the reader's language", () => {
  async function openForAdmin() {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    store.dispatch(api.util.resetApiState())
    stubApi((request) =>
      json(
        request.url.includes("/songs/search") ? { club: [], catalog: [] } : []
      )
    )
    const me = {
      user: { id: "u", name: "Tam", email: "t@t", avatarUrl: null },
      memberships: [
        {
          workspaceId: "w",
          role: "admin",
          managesShows: true,
          seesMembers: true,
          canInvite: true,
        },
      ],
    }
    await store.dispatch(
      authApi.util.upsertQueryData("getMe", undefined, me as unknown as MeDto)
    )
    render(
      <Provider store={store}>
        <ThemeProvider>
          <MemoryRouter>
            <CommandPalette open onOpenChange={() => undefined} />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    )
    return (value: string) =>
      fireEvent.change(screen.getByRole("combobox"), { target: { value } })
  }
  const names = () =>
    screen.getAllByRole("option").map((option) => option.textContent)

  it("finds pages by their Vietnamese name, typed without accents", async () => {
    inVietnamese()
    const search = await openForAdmin()
    expect(names()).toEqual([
      "Trang chủ",
      "Chương trình",
      "Câu lạc bộ",
      "Cá nhân",
      "Điền giờ rảnh",
      "Mời thành viên",
      "Soạn bài đăng",
      "Dùng giao diện tối",
    ])
    search("soan bai")
    expect(names()).toEqual(["Soạn bài đăng"])
    search("cau lac bo")
    expect(names()).toEqual([
      "Câu lạc bộ",
      "Tổng quan câu lạc bộ",
      "Thành viên câu lạc bộ",
      "Thống kê câu lạc bộ",
      "Lịch sử câu lạc bộ",
      "Cài đặt câu lạc bộ",
    ])
    search("thanh vien clb")
    expect(names()).toEqual(["Thành viên câu lạc bộ"])
    search("zzz")
    expect(await screen.findByText(/^Không tìm thấy “zzz”\./)).toBeVisible()
  })

  it("leaves no text behind in the code", async () => {
    act(() => putTexts("en", marked(en)))
    const search = await openForAdmin()
    // The key that closes it.
    expect(unmarked(document.body)).toEqual(["Esc"])
    search("club")
    expect(unmarked(document.body)).toEqual(["Esc"])
  })
})
