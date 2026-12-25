import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { authApi } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import type { HomeShowDto, MeDto, RehearsalPollDto } from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import { aShow, NOW } from "@/lib/overview.fixture"
import { aPoll, aPollTime, says } from "@/lib/polls.fixture"
import { ChooseTimes } from "@/pages/home/choose-times"
import { pollsOnHome } from "@/pages/home/home-polls"
import { aSetRehearsal } from "@/pages/show/rehearsals/polls/show.fixture"
import { json, stubApi } from "@/test/api"

const { space } = aShow(20, { space: { id: "s", name: "Tình Ca" } })
const other = aShow(9, { space: { id: "o", name: "Acoustic Night" } }).space
const on = (show: typeof space, poll: RehearsalPollDto) => ({
  show,
  poll: { ...poll, spaceId: show.id },
})
const page = (polls: Parameters<typeof ChooseTimes>[0]["polls"], day = 0) => (
  <Provider store={store}>
    <MemoryRouter>
      <ChooseTimes
        polls={polls}
        freeTime={
          day
            ? [
                {
                  start: NOW + day * DAY + 9 * HOUR,
                  end: NOW + day * DAY + 13 * HOUR,
                },
              ]
            : null
        }
      />
    </MemoryRouter>
  </Provider>
)
const question = () => screen.queryAllByText("When can you come?")
const everybody = [says("me", "yes"), says("an", "yes"), says("lan", "yes")]

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  store.dispatch(api.util.resetApiState())
  stubApi(() => json({}))
  await store.dispatch(
    authApi.util.upsertQueryData("getMe", undefined, {
      user: { id: "u", name: "me" },
      memberships: [
        { workspaceId: "w", memberId: "me", timezone: "Asia/Ho_Chi_Minh" },
      ],
    } as unknown as MeDto)
  )
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("what stands on Home", () => {
  it("is every question that needs the reader, the nearest answer day first", () => {
    const again = aPoll([aPollTime(4)], { id: "again", answerBy: "2026-12-24" })
    const shows = [
      {
        space,
        polls: [
          aPoll([aPollTime(6)], { id: "later", answerBy: "2026-12-27" }),
          aPoll([aPollTime(5)], { id: "sooner" }),
          // Somebody else's.
          aPoll([aPollTime(5)], { id: "x", calledMemberIds: ["an"] }),
          aPoll([], { id: "over" }),
        ],
        nextRehearsals: [
          { again },
          { again: null },
          { again: { ...again, id: "wish", state: "asked" } },
        ] as HomeShowDto["nextRehearsals"],
      },
    ]
    const found = pollsOnHome(shows, "me")
    expect(found.map(({ poll }) => poll.id)).toEqual([
      "again",
      "sooner",
      "later",
    ])
    expect(found.map(({ rehearsal }) => rehearsal !== undefined)).toEqual([
      true,
      false,
      false,
    ])
  })

  it("is nothing when there is no question", () => {
    render(page([]))
    expect(document.body).not.toHaveTextContent(/\S/)
  })
})

it("asks about the first one, and opens another in place", () => {
  render(
    page([
      on(space, aPoll([aPollTime(5)])),
      on(other, aPoll([aPollTime(6)], { id: "q" })),
    ])
  )
  expect(question()).toHaveLength(1)
  expect(document.body).toHaveFocus()
  fireEvent.click(screen.getByRole("button", { name: "Answer" }))
  expect(question()).toHaveLength(2)
  expect(document.activeElement).toHaveTextContent(/^Acoustic Night/)
})

it("asks only about times without an answer, and keeps what was answered in this visit", () => {
  const before = aPollTime(5, [says("me", "yes")])
  const { rerender } = render(page([on(space, aPoll([before, aPollTime(6)]))]))
  expect(screen.getAllByRole("listitem")).toHaveLength(1)
  rerender(page([on(space, aPoll([before, aPollTime(6, [says("me", "no")])]))]))
  expect(question()).toHaveLength(1)
  expect(screen.getAllByRole("listitem")).toHaveLength(1)
  expect(
    screen.getByRole("button", { name: "Can't come", pressed: true })
  ).toBeVisible()
})

it("shows the time that the reader has just suggested, with the way back", () => {
  const { rerender } = render(page([on(space, aPoll([aPollTime(5)]))]))
  const mine = aPollTime(6, [says("me", "yes")], {
    suggestedBy: { memberId: "me", name: "me" },
    canRemove: true,
  })
  rerender(page([on(space, aPoll([aPollTime(5), mine]))]))
  expect(screen.getAllByRole("listitem")).toHaveLength(2)
  expect(screen.getByRole("button", { name: "Take it back" })).toBeVisible()
})

it("says in one line that everything is answered, and opens it again to change something", () => {
  render(
    page([
      on(
        space,
        aPoll([
          aPollTime(5, [says("me", "late")]),
          aPollTime(6, [says("me", "no")]),
        ])
      ),
    ])
  )
  expect(question()).toEqual([])
  expect(screen.getByText(/You've answered/)).toBeVisible()
  expect(screen.getByRole("link")).toHaveAttribute(
    "href",
    "/app/shows/s/rehearsals?answers=p"
  )
  fireEvent.click(screen.getByRole("button", { name: "Change answers" }))
  expect(question()).toHaveLength(1)
  expect(
    screen.getByRole("button", { name: "Late", pressed: true })
  ).toBeVisible()
  expect(screen.getAllByRole("listitem")).toHaveLength(2)
  expect(document.activeElement).toHaveTextContent(/^Tình Ca/)
})

it("says when the rehearsal is as long as a new time is being chosen, and what to know", () => {
  const poll = aPoll([aPollTime(5)], { note: "Mang theo metronome" })
  const rehearsal = aSetRehearsal({ again: poll })
  for (const times of [poll, aPoll([aPollTime(5, [says("me", "yes")])])]) {
    render(page([{ ...on(space, times), rehearsal }]))
    expect(
      screen.getByText(
        /^Now: Tue 29 Dec, 19:00–21:00\. The old time stands until a new one is set\.$/
      )
    ).toBeVisible()
    if (times === poll)
      expect(screen.getByText("Mang theo metronome")).toBeVisible()
    cleanup()
  }
})

it("opens nothing by itself when a time is added while the reader looks", () => {
  const answered = aPollTime(5, [says("me", "yes")])
  const { rerender } = render(page([on(space, aPoll([answered]))]))
  rerender(page([on(space, aPoll([answered, aPollTime(6)]))]))
  expect(question()).toEqual([])
  expect(screen.getByRole("button", { name: "Answer" })).toBeVisible()
})

describe("a time that suits everybody", () => {
  const ready = aPoll([
    aPollTime(5, [says("me", "yes"), says("an", "no")], { canSet: true }),
    aPollTime(6, everybody, { canSet: true }),
  ])

  it("can be set right here, and only that one", () => {
    render(page([on(space, ready)]))
    const set = screen.getByRole("button", { name: "Set this time" })
    expect(set).toHaveAccessibleDescription(/29 Dec/)
    expect(screen.getByText("Everyone can come")).toBeVisible()
  })

  it("says what it is now in place of the question", async () => {
    vi.unstubAllGlobals()
    const requests = stubApi((request) =>
      json(
        request.url.endsWith("/set")
          ? {
              rehearsal: {
                id: "p",
                spaceId: "s",
                startsAt: ready.times[1].startsAt,
                endsAt: ready.times[1].endsAt,
                location: "Phòng CLB",
                note: "",
                fullCast: false,
                songIds: [],
                calledMemberIds: ["me"],
                replies: [],
                previous: null,
                changedAt: null,
              },
              warnings: [],
              undoId: "undo",
            }
          : []
      )
    )
    Element.prototype.scrollIntoView = () => {}
    const { rerender } = render(page([on(space, ready)]))
    fireEvent.click(screen.getByRole("button", { name: "Set this time" }))
    const title = await screen.findByRole("heading", { name: /^Set: / })
    expect(title).toHaveTextContent("Tue 29 Dec, 19:00–21:00, Phòng CLB")
    expect(screen.getByText(/^Tình Ca: “Tình Cờ”/)).toBeVisible()
    await waitFor(() => expect(title).toHaveFocus())
    expect(requests[0].url).toContain("/spaces/s/rehearsal-polls/p/set")
    // It is no question any more, and stays all the same.
    act(() => rerender(page([])))
    expect(screen.getByRole("button", { name: "Undo" })).toBeVisible()
  })
})

it("fills in from free time as in the show", () => {
  render(page([on(space, aPoll([aPollTime(5), aPollTime(6)]))], 5))
  const group = screen.getByText("When can you come?").closest("section")!
  expect(
    within(group).getByRole("button", { name: "Use my free time" })
  ).toBeVisible()
})
