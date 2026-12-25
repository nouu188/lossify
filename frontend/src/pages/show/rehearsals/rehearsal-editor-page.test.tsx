import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import type {
  CreateRehearsalInput,
  RehearsalDto,
  SongDto,
} from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import { aShow, at, NOW } from "@/lib/overview.fixture"
import {
  everyHour,
  severalTimes,
  timeFields,
} from "@/pages/show/rehearsals/planner/late-parts"
import RehearsalEditorPage from "@/pages/show/rehearsals/rehearsal-editor-page"
import { json, stubApi } from "@/test/api"
import { enterDate, typeTime } from "@/test/fields"
import { inVietnamese } from "@/test/languages"

const PAST: RehearsalDto = {
  id: "r",
  spaceId: "s",
  startsAt: at(-5 * DAY),
  endsAt: at(-5 * DAY + 2 * HOUR),
  location: "Phòng CLB",
  note: "",
  fullCast: true,
  songIds: [],
  calledMemberIds: ["an"],
  replies: [],
  previous: null,
  changedAt: null,
  again: null,
  canSuggestTime: false,
  updatedBy: null,
  version: 1,
  updatedAt: at(-6 * DAY),
}

const SONG = {
  id: "0196a000-0000-7000-8000-000000000001",
  title: "Tình Cờ",
  artist: "",
  durationSeconds: 240,
  needs: [],
  assignments: [],
} as unknown as SongDto

let gone: boolean
let noFreeTime: boolean
/** In the show. The first one has the id "an". */
let people: string[]
/** `days`: until the show. */
function open(days: number, role: "admin" | "member", path = "new") {
  const { space } = aShow(days, {
    space: { id: "s", workspaceId: "w", name: "Tình Ca" },
  })
  let { eventAt } = space
  const lineup = [{ type: "song", id: "l", songId: SONG.id }]
  const planned = [PAST]
  const requests = stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    if (request.method !== "GET") {
      const change = await request.clone().json()
      if (pathname.endsWith("/rehearsals")) {
        const rehearsal = { ...PAST, ...change, id: "new" }
        planned.push(rehearsal)
        return json({ rehearsal, warnings: [] })
      }
      if (pathname.endsWith("/rehearsals/r"))
        return json({ rehearsal: { ...PAST, ...change }, warnings: [] })
      ;({ eventAt } = change)
      return json({ ...space, eventAt, lineup: [] })
    }
    if (pathname === "/api/me")
      return json({
        user: { id: "u" },
        memberships: [
          {
            workspaceId: "w",
            memberId: "me",
            role,
            timezone: "Asia/Ho_Chi_Minh",
            parts: [],
          },
        ],
      })
    if (gone && pathname.startsWith("/api/spaces"))
      return json(
        { status: 404, code: "x", title: "Not found", reason: "not-found" },
        404
      )
    if (pathname === "/api/spaces/s") return json({ ...space, eventAt, lineup })
    if (pathname.endsWith("/songs")) return json([SONG])
    if (pathname.endsWith("/members"))
      return json(
        people.map((name, i) => ({
          memberId: i ? `member-${i}` : "an",
          name,
          avatarUrl: null,
          capabilities: [],
          partsBy: null,
          partsOpen: false,
          role: "member",
        }))
      )
    if (pathname.endsWith("/rehearsals")) return json(planned)
    if (noFreeTime && pathname.endsWith("/availability"))
      return json({ status: 400, code: "x", title: "Error" }, 400)
    if (pathname.endsWith("/availability"))
      return json({
        from: at(0),
        to: at(DAY),
        // Saturday 26/12, 14:00–22:00
        members: [
          {
            memberId: "an",
            busy: [],
            slots: [
              {
                id: "slot",
                startsAt: at(3 * DAY + 5 * HOUR),
                endsAt: at(3 * DAY + 13 * HOUR),
              },
            ],
          },
        ],
      })
    if (pathname === "/api/workspaces/w") return json({ recentLocations: [] })
    return json([])
  })
  const router = createMemoryRouter(
    [
      {
        path: "/app/shows/:spaceId/rehearsals/:rehearsalId/edit",
        element: <RehearsalEditorPage />,
      },
      {
        path: "/app/shows/:spaceId/rehearsals/new",
        element: <RehearsalEditorPage />,
      },
      { path: "*", element: null },
    ],
    { initialEntries: [`/app/shows/s/rehearsals/${path}`] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  return {
    search: () => router.state.location.search,
    asked: (what: string) => requests.filter((r) => r.url.includes(what)),
    sent: async () =>
      (await requests
        .filter((r) => r.method === "POST")
        .at(-1)
        ?.json()) as CreateRehearsalInput | undefined,
  }
}

// They come a moment after the page. What these tests are about begins once they are there.
beforeAll(async () => {
  await Promise.all([timeFields.get(), severalTimes.get(), everyHour.get()])
})

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  store.dispatch(api.util.resetApiState())
  gone = false
  noFreeTime = false
  people = ["Minh An"]
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
})

it("shows nothing of the show any more once the reader is not in it, although it was open", async () => {
  open(20, "member")
  await screen.findByRole("heading", { name: "Find a time" })
  gone = true
  act(() => {
    store.dispatch(api.util.invalidateTags([{ type: "Space", id: "s" }]))
  })
  expect(
    await screen.findByRole("heading", { name: "This show isn't available" })
  ).toBeVisible()
  expect(screen.queryByText("Minh An")).toBeNull()
  expect(screen.queryByRole("heading", { name: "Find a time" })).toBeNull()
})

it("sends show admins to a club admin once the show is over, and says so in both languages", async () => {
  open(-3, "member")
  expect(
    await screen.findByText(
      /If it has moved, ask a club admin to change the date\.$/
    )
  ).toBeVisible()
  expect(screen.queryByRole("button", { name: "Change the date" })).toBeNull()
  inVietnamese()
  expect(
    screen.getByText(/nhờ quản trị viên câu lạc bộ đổi ngày diễn\.$/)
  ).toBeVisible()
})

it.each([
  [-3, "admin"],
  // The show was last night. For its admins it is over a day after it began.
  [-1, "member"],
] as const)("offers another date (%i days, %s)", async (days, role) => {
  open(days, role)
  expect(
    await screen.findByRole("button", { name: "Change the date" })
  ).toBeVisible()
})

it("does not ask for free time that a show admin may not read any more, and still corrects a rehearsal", async () => {
  const { asked } = open(-3, "member", "r/edit")
  await screen.findAllByRole("button", { name: /^Save/ })
  expect(screen.queryByRole("heading", { name: "Find a time" })).toBeNull()
  expect(screen.queryByText("Find a better time")).toBeNull()
  expect(asked("/availability")).toHaveLength(0)
  // Nor does it say that somebody has marked none.
  expect(screen.queryByText(/marked/)).toBeNull()
})

it("asks nobody to be told when a past rehearsal is corrected", async () => {
  open(20, "admin", "r/edit")
  const [save] = await screen.findAllByRole("button", { name: /^Save/ })
  enterDate(screen.getByLabelText("Date"), "17/12/2026")
  fireEvent.click(save)
  expect(
    await screen.findByRole("heading", { name: "Changes saved" })
  ).toBeVisible()
  expect(screen.queryByText(/Tell them/)).toBeNull()
  expect(screen.queryByText(/Will you be there|has moved/)).toBeNull()
  expect(screen.queryByRole("button", { name: /^(Copy|Share)/ })).toBeNull()
  expect(screen.getByRole("link", { name: "Back to rehearsals" })).toBeVisible()
})

it("goes on from the heading of the planner once the show has a new date", async () => {
  open(-3, "admin")
  fireEvent.click(
    await screen.findByRole("button", { name: "Change the date" })
  )
  enterDate(await screen.findByLabelText("Date"), "20/1/2027")
  fireEvent.click(screen.getByRole("button", { name: "Save show" }))
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Plan a rehearsal" })
    ).toHaveFocus()
  )
})

it("goes on asking for club admins", async () => {
  const { asked } = open(-3, "admin", "r/edit")
  await waitFor(() => expect(asked("/availability")).toHaveLength(1))
})

it("cuts a rehearsal at midnight, and gives it its length back with an earlier start", async () => {
  open(20, "admin")
  const start = await screen.findByLabelText("Start")
  const end = screen.getByLabelText("End")
  typeTime(start, "19:00")
  expect(end).toHaveTextContent("21:00")
  typeTime(start, "23:00")
  expect(end).toHaveTextContent("24:00")
  expect(screen.getByRole("button", { name: /^1\sh$/ })).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  expect(screen.getByRole("button", { name: /^2\sh$/ })).toBeDisabled()
  typeTime(start, "18:00")
  expect(end).toHaveTextContent("20:00")
})

const everyone = () => screen.getByRole("radio", { name: "Everyone" })
const hour = (name: RegExp) => screen.findByRole("button", { name })

it("opens at the hours of the whole show when somebody comes to see free time", async () => {
  open(20, "admin", "new?view=hours")
  expect(await hour(/^Sat 26 Dec, 14:00–15:00, 1 free$/)).toBeVisible()
  expect(everyone()).toBeChecked()
  expect(screen.getByRole("heading", { name: "When?" })).toHaveFocus()
  // Nothing is chosen before somebody does.
  expect(screen.getByLabelText("Date")).toHaveValue("")
  fireEvent.click(await hour(/^Sat 26 Dec, 17:00/))
  expect(screen.getByLabelText("Date")).toHaveValue("Sat 26 Dec 2026")
  expect(screen.getByLabelText("Start")).toHaveTextContent("17:00")
  expect(screen.getByLabelText("End")).toHaveTextContent("19:00")
  // The list has the same time.
  fireEvent.click(screen.getByRole("button", { name: "Best times" }))
  expect(
    screen.getByText("When most people are free in the next 14 days")
  ).toBeVisible()
})

it("keeps the week on show in its address, and asks everybody about that week", async () => {
  const { search } = open(20, "admin", "new?view=hours")
  fireEvent.click(await hour(/^Next week, 28 Dec–3 Jan/))
  expect(search()).toBe("?view=hours&week=2026-12-28")
  cleanup()
  open(20, "admin", `new${search()}`)
  expect(
    await screen.findByText(/Nobody has marked free time for next week/)
  ).toBeVisible()
  const copied = vi.fn(() => Promise.resolve())
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: copied } })
  fireEvent.click(await hour(/^Copy a reminder/))
  await waitFor(() => expect(copied).toHaveBeenCalled())
  expect(copied.mock.calls).toEqual([
    [
      `Hi An. Can you mark when you're free on 28 Dec–3 Jan, so we can plan rehearsals for Tình Ca? Mark it here: ${window.location.origin}/app/me?week=2026-12-28#free-time`,
    ],
  ])

  // Three names that are all of them say nothing.
  cleanup()
  people = ["Minh An", "Lan", "Tú"]
  store.dispatch(api.util.resetApiState())
  copied.mockClear()
  open(20, "admin", `new${search()}`)
  fireEvent.click(await hour(/^Copy a reminder/))
  await waitFor(() =>
    expect(copied).toHaveBeenCalledWith(
      expect.stringMatching(/^Hi everyone\. Can you .* for Tình Ca\? Mark it/)
    )
  )
})

it("does not bring back a draft with songs when somebody comes to see free time", async () => {
  open(20, "admin", `new?songs=${SONG.id}`)
  fireEvent.change(await screen.findByLabelText(/^Note/), {
    target: { value: "Bring cables" },
  })
  await waitFor(() => expect(window.sessionStorage).toHaveLength(1))
  cleanup()
  open(20, "admin", "new?view=hours")
  await hour(/^Sat 26 Dec, 14:00/)
  expect(everyone()).toBeChecked()
  expect(screen.getByLabelText(/^Note/)).toHaveValue("")
})

it("plans another one with everything but the time and the note", async () => {
  const { sent } = open(20, "admin", "new?view=hours")
  fireEvent.click(await screen.findByRole("button", { name: /^3\sh$/ }))
  fireEvent.click(await hour(/^Sat 26 Dec, 17:00/))
  fireEvent.change(screen.getByLabelText("Place"), {
    target: { value: "Studio B2" },
  })
  fireEvent.change(screen.getByLabelText(/^Note/), {
    target: { value: "Bring cables" },
  })
  fireEvent.click(screen.getAllByRole("button", { name: "Plan rehearsal" })[0])
  fireEvent.click(await hour(/^Plan another one$/))
  // The first one is taken now, and shows.
  expect(
    await hour(/^Sat 26 Dec, 17:00–18:00, 0 free, rehearsal already planned$/)
  ).toHaveAttribute("aria-pressed", "false")
  expect(everyone()).toBeChecked()
  expect(screen.getByRole("heading", { name: "When?" })).toHaveFocus()
  expect(screen.getByLabelText("Date")).toHaveValue("")
  expect(screen.getByLabelText("Place")).toHaveValue("Studio B2")
  expect(screen.getByLabelText(/^Note/)).toHaveValue("")
  expect(screen.getByRole("button", { name: /^3\sh$/ })).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  fireEvent.click(await hour(/^Sat 26 Dec, 14:00/))
  fireEvent.click(screen.getAllByRole("button", { name: "Plan rehearsal" })[0])
  await screen.findByRole("button", { name: "Plan another one" })
  expect(await sent()).toMatchObject({
    startsAt: at(3 * DAY + 5 * HOUR),
    endsAt: at(3 * DAY + 8 * HOUR),
    location: "Studio B2",
    fullCast: true,
  })
})

it("says so when free time could not be loaded, and tries again", async () => {
  noFreeTime = true
  open(20, "admin")
  expect(await screen.findByText(/^Couldn't load free time/)).toBeVisible()
  expect(screen.queryByRole("button", { name: "Every hour" })).toBeNull()
  noFreeTime = false
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  expect(await hour(/^Every hour$/)).toBeVisible()
})
