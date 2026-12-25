import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import type { PollTimeDto, RehearsalPollDto } from "@/contracts/api"
import { NOW } from "@/lib/overview.fixture"
import { aPoll, aPollTime, says } from "@/lib/polls.fixture"
import {
  aSetRehearsal,
  openShow,
  SONG_ID,
  stubBrowser,
} from "@/pages/show/rehearsals/polls/show.fixture"
import { json } from "@/test/api"

const AN = { memberId: "an", name: "Minh An" }
const managed = (
  times: PollTimeDto[],
  more: Partial<RehearsalPollDto> = {}
): RehearsalPollDto =>
  aPoll(
    times.map((time) => ({ ...time, canSet: true, canRemove: true })),
    { canManage: true, songIds: [SONG_ID], ...more }
  )
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const refused = (code: string, current?: unknown) =>
  json({ status: 409, code, title: code, current }, 409)

const scrolledTo = vi.fn()

beforeEach(() => {
  scrolledTo.mockReset()
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  store.dispatch(api.util.resetApiState())
  stubBrowser(vi.stubGlobal)
  Element.prototype.scrollIntoView = scrolledTo
  window.scrollBy = () => {}
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
})

describe("a rehearsal without a time", () => {
  it("stands above those that have one, with a question for whoever is needed", async () => {
    openShow({
      canManage: false,
      polls: [aPoll([aPollTime(5)], { songIds: [SONG_ID] })],
      rehearsals: [aSetRehearsal()],
    })
    expect(await screen.findByText("When can you come?")).toBeVisible()
    const headings = screen
      .getAllByRole("heading")
      .map((heading) => heading.textContent)
    expect(headings.indexOf("Choosing a time")).toBeLessThan(
      headings.indexOf("Planned")
    )
    expect(screen.queryByRole("link", { name: /^Edit/ })).toBeNull()
    expect(screen.queryByRole("button", { name: "Set this time" })).toBeNull()
  })

  it("tells whoever runs it what each time would mean", async () => {
    openShow({
      polls: [
        managed([
          aPollTime(3, [says("me", "yes"), says("an", "no", "Minh An")]),
        ]),
      ],
    })
    const row = (await screen.findByText(/1 can come/)).closest("li")!
    expect(row).toHaveTextContent(/1\scan't come/)
    expect(row).toHaveTextContent(/Without Minh An/)
    // Lan has not answered, and their free time covers it.
    expect(row).toHaveTextContent(
      "1 of those who haven't answered is free then"
    )
    expect(button(/1 of 3 people|2 of 3 people/)).toBeInTheDocument()
  })

  it("is set with one press, says what to send, and can be undone", async () => {
    const poll = managed([aPollTime(6, [says("me", "yes")])])
    const set = aSetRehearsal({
      id: "p",
      changedAt: new Date(NOW).toISOString(),
    })
    const { changes, at } = openShow({
      // A link to the question, which the rehearsal inherits with the id.
      path: "?answers=p",
      polls: [poll],
      answer: ({ path }, server) => {
        if (path.endsWith("/set")) {
          server.polls = []
          server.rehearsals = [set]
          return json({ rehearsal: set, warnings: [], undoId: "undo" })
        }
        server.polls = [poll]
        server.rehearsals = []
        return json({ poll })
      },
    })
    fireEvent.click(
      await screen.findByRole("button", { name: "Set this time" })
    )
    const title = await screen.findByRole("heading", { name: /^Set: / })
    expect(title).toHaveTextContent("Tue 29 Dec, 19:00–21:00, Phòng CLB")
    expect(title).toHaveFocus()
    expect(changes[0]).toEqual({
      method: "POST",
      path: "rehearsal-polls/p/set",
      body: { timeId: "t6", version: 1 },
    })
    await waitFor(() =>
      expect(screen.queryByText("Choosing a time")).toBeNull()
    )
    // The row is there, and does not say again what stands above it.
    expect(screen.getAllByText(/19:00–21:00/).length).toBeGreaterThan(1)
    expect(screen.queryByText("Time set.")).toBeNull()
    await new Promise(requestAnimationFrame)
    // Not on to the new row.
    const days = scrolledTo.mock.contexts.filter((to) =>
      (to as Element).closest("[id^=day-]")
    )
    expect(days).toHaveLength(0)
    expect(at().search).toBe("")

    fireEvent.click(button("Undo"))
    await screen.findByRole("heading", { name: "Choosing a time" })
    expect(changes[1]).toMatchObject({
      path: "rehearsals/p/unset",
      body: { undoId: "undo" },
    })
    expect(screen.queryByRole("heading", { name: /^Set: / })).toBeNull()
  })

  it("shows that it is on its way, and sends one request for two presses", async () => {
    let arrive = () => {}
    const { changes } = openShow({
      polls: [managed([aPollTime(5), aPollTime(6)])],
      answer: () =>
        new Promise<Response>((resolve) => {
          arrive = () =>
            resolve(
              json({ rehearsal: aSetRehearsal(), warnings: [], undoId: "u" })
            )
        }),
    })
    const [first, second] = await screen.findAllByRole("button", {
      name: "Set this time",
    })
    fireEvent.click(second)
    await waitFor(() => expect(second).toHaveTextContent("Saving…"))
    expect(first).toHaveTextContent("Set this time")
    fireEvent.click(second)
    fireEvent.click(first)
    await waitFor(() => expect(changes).toHaveLength(1))
    arrive()
    await screen.findByRole("heading", { name: /^Set: / })
    expect(changes).toHaveLength(1)
  })

  it("asks for the place first where nobody has said it", async () => {
    const { changes } = openShow({
      polls: [managed([aPollTime(6)], { location: "" })],
      answer: () =>
        json({ rehearsal: aSetRehearsal(), warnings: [], undoId: "undo" }),
    })
    fireEvent.click(
      await screen.findByRole("button", { name: "Set this time" })
    )
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent("Tue 29 Dec, 19:00–21:00")
    const ok = within(dialog).getByRole("button", { name: "Set the time" })
    fireEvent.click(ok)
    expect(changes).toEqual([])
    expect(within(dialog).getByRole("textbox")).toHaveFocus()
    fireEvent.click(within(dialog).getByRole("button", { name: "Studio B2" }))
    fireEvent.click(ok)
    await waitFor(() =>
      expect(changes[0].body).toEqual({
        timeId: "t6",
        version: 1,
        location: "Studio B2",
      })
    )
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /^Set: / })).toHaveFocus()
    )
  })

  it("is done when two people set the same time, without an undo for the slower one", async () => {
    openShow({
      polls: [managed([aPollTime(6)])],
      answer: () => refused("poll/closed", aSetRehearsal({ id: "p" })),
    })
    fireEvent.click(
      await screen.findByRole("button", { name: "Set this time" })
    )
    await screen.findByRole("heading", { name: /^Set: / })
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("asks to look again when the rehearsal has changed meanwhile", async () => {
    openShow({
      polls: [managed([aPollTime(6)])],
      answer: () => refused("conflict/stale-version", managed([aPollTime(6)])),
    })
    fireEvent.click(
      await screen.findByRole("button", { name: "Set this time" })
    )
    expect(await screen.findByText(/has just changed/)).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: /^Set: / })).toBeNull()
  })

  it("counts nobody in words as long as nobody has answered", async () => {
    openShow({ polls: [managed([aPollTime(5)])] })
    expect(
      await screen.findByRole("button", { name: "3 people, no answers yet" })
    ).toBeVisible()
  })

  it("can only be edited or cancelled once all its times have passed", async () => {
    openShow({ polls: [managed([])] })
    expect(await screen.findByText("These times have passed.")).toBeVisible()
    expect(screen.getByRole("link", { name: /^Edit/ })).toHaveAttribute(
      "href",
      "/app/shows/s/rehearsals/choosing/p/edit"
    )
  })
})

describe("a link to one of them", () => {
  const notMine = { songIds: [SONG_ID], calledMemberIds: ["an", "lan"] }

  it("shows it also to somebody it does not need", async () => {
    openShow({
      path: "?answers=p",
      canManage: false,
      polls: [aPoll([aPollTime(5)], notMine)],
      rehearsals: [aSetRehearsal()],
    })
    expect(
      await screen.findByRole("heading", { name: "Choosing a time" })
    ).toBeVisible()
    expect(button("All")).toHaveAttribute("aria-pressed", "true")
  })

  it("says so when it is gone", async () => {
    const { at } = openShow({
      path: "?answers=gone",
      rehearsals: [aSetRehearsal()],
    })
    expect(
      await screen.findByText("This rehearsal isn't planned any more.")
    ).toBeVisible()
    await waitFor(() => expect(at().search).toBe(""))
    expect(screen.getByText(/isn't planned any more/)).toBeVisible()
  })
})

describe("writing down what somebody said", () => {
  it("leaves their own word alone", async () => {
    const { changes } = openShow({
      polls: [
        managed([aPollTime(5, [says("an", "yes", "Minh An")]), aPollTime(6)]),
      ],
      answer: ({ path }) =>
        path.includes("/answers/") ? json(managed([])) : undefined,
    })
    fireEvent.click(await screen.findByRole("button", { name: /answered/ }))
    fireEvent.click(await screen.findByRole("button", { name: /Minh An/ }))
    const sheet = await screen.findByRole("dialog")
    expect(sheet).toHaveTextContent("When can Minh An come?")
    expect(sheet).toHaveTextContent(
      "Only Minh An can change their own answers."
    )
    fireEvent.click(within(sheet).getByRole("button", { name: "Late" }))
    await waitFor(() =>
      expect(changes).toEqual([
        {
          method: "PUT",
          path: "rehearsal-polls/p/answers/an",
          body: { answers: [{ timeId: "t6", reply: "late" }] },
        },
      ])
    )
  })

  it("is over for the admin of a show together with the show", async () => {
    openShow({ showIn: -2, polls: [managed([aPollTime(5)])] })
    fireEvent.click(await screen.findByRole("button", { name: /no answers/ }))
    expect(await screen.findByText("Lan")).toBeVisible()
    expect(screen.queryByRole("button", { name: /Lan/ })).toBeNull()
  })
})

describe("a rehearsal that has a time", () => {
  const wish = aPollTime(8, [says("an", "yes", "Minh An")], {
    suggestedBy: AN,
    counts: null,
  })

  it("shows whoever runs it what somebody suggests, and stays when they keep it", async () => {
    const asked = managed([wish], { id: "r", state: "asked", answerBy: "" })
    const { changes } = openShow({
      rehearsals: [aSetRehearsal({ again: asked })],
      answer: (_, server) => {
        server.rehearsals = [aSetRehearsal()]
        return undefined
      },
    })
    expect(
      await screen.findByText("Minh An suggests another time.")
    ).toBeVisible()
    // Once is enough.
    expect(screen.queryByText("Suggested by Minh An.")).toBeNull()
    // Theirs is no news. The others are free on another day.
    expect(
      await screen.findByText("Nobody else has marked this time as free.")
    ).toBeVisible()
    fireEvent.click(button("Keep this time"))
    await waitFor(() =>
      expect(screen.queryByText("Minh An suggests another time.")).toBeNull()
    )
    expect(changes[0].path).toBe("rehearsal-polls/r/keep")
    expect(document.activeElement).toHaveTextContent("19:00–21:00")
  })

  it("asks before the answers of others go with the other times", async () => {
    const again = managed(
      [aPollTime(8, [says("me", "yes"), says("an", "yes", "Minh An")])],
      { id: "r" }
    )
    const { changes } = openShow({
      rehearsals: [aSetRehearsal({ again })],
      answer: (_, server) => {
        server.rehearsals = [aSetRehearsal()]
        return undefined
      },
    })
    const keep = await screen.findByRole("button", { name: "Keep this time" })
    keep.focus()
    fireEvent.click(keep)
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent("Keep Tue 29 Dec, 19:00–21:00?")
    expect(dialog).toHaveTextContent(
      /1\sperson has answered the other times\. Those answers will be removed\./
    )
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Keep choosing" })
    )
    await waitFor(() => expect(keep).toHaveFocus())
    expect(changes).toEqual([])

    fireEvent.click(keep)
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Keep this time",
      })
    )
    await waitFor(() => expect(changes).toHaveLength(1))
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /19:00–21:00/ })).toHaveFocus()
    )
  })

  it("keeps the time with one press while nobody else has answered", async () => {
    const again = managed([aPollTime(8, [says("me", "yes")])], { id: "r" })
    const { changes } = openShow({
      rehearsals: [aSetRehearsal({ again })],
    })
    fireEvent.click(
      await screen.findByRole("button", { name: "Keep this time" })
    )
    await waitFor(() => expect(changes).toHaveLength(1))
  })

  it("says that the old time stands when a wish was set and is undone", async () => {
    const asked = managed([wish], { id: "r", state: "asked", answerBy: "" })
    const before = aSetRehearsal({ again: asked })
    const moved = aSetRehearsal({
      startsAt: wish.startsAt,
      endsAt: wish.endsAt,
    })
    openShow({
      rehearsals: [before],
      answer: ({ path }, server) => {
        const isSet = path.endsWith("/set")
        server.rehearsals = [isSet ? moved : before]
        return json(
          isSet
            ? { rehearsal: moved, warnings: [], undoId: "u" }
            : { poll: null }
        )
      },
    })
    fireEvent.click(
      await screen.findByRole("button", { name: "Set this time" })
    )
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(
      await screen.findByText("The rehearsal stays at its time")
    ).toBeInTheDocument()
  })

  it("says nothing of a wish to anybody but whoever runs it", async () => {
    const mine = aPollTime(8, [says("me", "yes")], {
      suggestedBy: { memberId: "me", name: "Tam Lê" },
      canRemove: true,
      counts: null,
    })
    openShow({
      canManage: false,
      rehearsals: [
        aSetRehearsal({
          again: aPoll([mine], { id: "r", state: "asked", answerBy: "" }),
          replies: [{ memberId: "me", reply: "no", note: "", setBy: null }],
        }),
      ],
    })
    expect(await screen.findByText(/You suggested/)).toHaveTextContent(
      /Thu 31 Dec, 19:00–\u206021:00/
    )
    expect(button("Take it back")).toBeInTheDocument()
    expect(screen.queryByText(/another time\.$/)).toBeNull()
  })

  it("asks about the other times below the one that still stands", async () => {
    openShow({
      canManage: false,
      rehearsals: [
        aSetRehearsal({
          again: aPoll([aPollTime(8)], { id: "r", songIds: [SONG_ID] }),
        }),
      ],
    })
    expect(
      await screen.findByText(/The old time stands until a new one is set/)
    ).toBeVisible()
    expect(screen.getByText("When can you come?")).toBeVisible()
    expect(screen.getByText("Will you be there?")).toBeVisible()
    expect(screen.queryByRole("button", { name: "Keep this time" })).toBeNull()
  })
})
