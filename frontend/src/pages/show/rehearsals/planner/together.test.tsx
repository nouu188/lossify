import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { DAY, HOUR } from "@/contracts/logic"
import { at, NOW } from "@/lib/overview.fixture"
import { aPoll, aPollTime, says } from "@/lib/polls.fixture"
import {
  severalTimes,
  timeFields,
} from "@/pages/show/rehearsals/planner/late-parts"
import {
  aSetRehearsal,
  openShow,
  SONG_ID,
  stubBrowser,
} from "@/pages/show/rehearsals/polls/show.fixture"
import { json } from "@/test/api"
import { enterDate } from "@/test/fields"

const ID = (n: number) => `0196a000-0000-7000-8000-00000000000${n}`
const poll = aPoll(
  [
    aPollTime(5, [says("an", "yes")], { id: ID(5) }),
    aPollTime(6, [], { id: ID(6) }),
  ],
  { canManage: true, songIds: [SONG_ID], version: 4 }
)
/** Without the spaces that hold a number and its word together. */
const named = (name: string | RegExp) => ({
  name: (said: string) => {
    const plain = said.replaceAll("\u00a0", " ")
    return typeof name === "string" ? plain === name : name.test(plain)
  },
})
const button = (name: string | RegExp) =>
  screen.getAllByRole("button", named(name))[0]
const click = (name: string | RegExp) => fireEvent.click(button(name))
/** The list of what is chosen. */
const chosen = () =>
  screen
    .queryAllByRole("button", { name: /^Take off/ })
    .map((b) => b.getAttribute("aria-label")!.replaceAll("\u00a0", " "))
const instant = (day: number, hour: number) => at(day * DAY + (hour - 9) * HOUR)

// By the time somebody has read the first step they are here.
beforeAll(() => Promise.all([timeFields.get(), severalTimes.get()]))
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  store.dispatch(api.util.resetApiState())
  stubBrowser(vi.stubGlobal)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
})

describe("a new one", () => {
  const open = (options: Partial<Parameters<typeof openShow>[0]> = {}) =>
    openShow({
      path: `/new?songs=${SONG_ID}`,
      answer: () => json(poll, 201),
      ...options,
    })
  const start = async () => {
    await screen.findByRole("button", { name: "Choose together" })
    click("Choose together")
  }

  it("sets one time as always, unless somebody chooses otherwise", async () => {
    open()
    expect(
      await screen.findByRole("button", { name: "Set the time now" })
    ).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByLabelText("End")).toBeInTheDocument()
    expect(button("Plan rehearsal")).toBeInTheDocument()
  })

  it("takes several times, from the list and by hand, and starts without a place", async () => {
    const { changes, at: where } = open()
    await start()
    expect(screen.queryByLabelText("End")).toBeNull()
    expect(chosen()).toEqual([])
    click(/^Sat 26 Dec, 19:00–21:00/)
    enterDate(screen.getByLabelText("Date"), "30/12/2026")
    click("Add this time")
    expect(chosen()).toEqual([
      "Take off Sat 26 Dec, 19:00–21:00",
      "Take off Wed 30 Dec, 19:00–21:00",
    ])
    expect(screen.getByLabelText("Date")).toHaveValue("")
    click("Start choosing")
    expect(
      await screen.findByRole("heading", { name: "People can answer now" })
    ).toHaveFocus()
    expect(changes).toEqual([
      {
        method: "POST",
        path: "rehearsal-polls",
        body: {
          minutes: 120,
          location: "",
          note: "",
          fullCast: false,
          songIds: [SONG_ID],
          times: [instant(3, 19), instant(7, 19)],
        },
      },
    ])
    expect(screen.getByRole("button", { name: /Copy/ })).toBeVisible()
    expect(where().pathname).toContain("/new")
  })

  it("takes a time off with the press that chose it", async () => {
    open()
    await start()
    click(/^Sat 26 Dec, 19:00–21:00/)
    expect(chosen()).toHaveLength(1)
    click(/^Sat 26 Dec, 19:00–21:00/)
    expect(chosen()).toEqual([])
  })

  it("chooses in the grid too, where every hour of a chosen time takes it off", async () => {
    open()
    await start()
    click("Every hour")
    fireEvent.click(
      await screen.findByRole("button", named(/^Sat 26 Dec, 14:00/))
    )
    fireEvent.click(screen.getByRole("button", named(/^Sat 26 Dec, 18:00/)))
    expect(chosen()).toEqual([
      "Take off Sat 26 Dec, 14:00–16:00",
      "Take off Sat 26 Dec, 18:00–20:00",
    ])
    fireEvent.click(screen.getByRole("button", named(/^Sat 26 Dec, 15:00/)))
    expect(chosen()).toEqual(["Take off Sat 26 Dec, 18:00–20:00"])
  })

  it("chooses from half hours, and the press that chose a time takes the same one off", async () => {
    const { changes } = open()
    await start()
    click("Every hour")
    fireEvent.click(
      await screen.findByRole("button", named("17–18, half hours"))
    )
    const half = (from: string) => click(new RegExp(`^Sat 26 Dec, ${from}`))
    half("17:30–18:00")
    // Beside a chosen time, and inside of it.
    half("17:00–17:30")
    expect(chosen()).toEqual([
      "Take off Sat 26 Dec, 17:00–19:00",
      "Take off Sat 26 Dec, 17:30–19:30",
    ])
    half("17:30–18:00")
    expect(chosen()).toEqual(["Take off Sat 26 Dec, 17:00–19:00"])
    half("17:30–18:00")
    expect(chosen()).toEqual([])
    half("17:30–18:00")
    // It stays open while they look at the best times.
    click("Best times")
    click("Every hour")
    // Closed again, its hour takes the time off as well.
    click("17–17:30, half hours")
    expect(button(/^Sat 26 Dec, 17:00–18:00/)).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    half("17:00–18:00")
    expect(chosen()).toEqual([])
    half("16:00–17:00")
    click("17–18, half hours")
    half("17:30–18:00")
    expect(chosen()).toEqual([])
    half("17:30–18:00")
    click("Start choosing")
    await screen.findByRole("heading", { name: "People can answer now" })
    expect(changes).toMatchObject([{ body: { times: [instant(3, 17.5)] } }])
  })

  it("stays in the week of the grid when its last time goes", async () => {
    open({ slots: [{ from: 7 * DAY + 5 * HOUR, to: 7 * DAY + 13 * HOUR }] })
    await start()
    enterDate(screen.getByLabelText("Date"), "30/12/2026")
    click("Add this time")
    click("Every hour")
    const hour = await screen.findByRole("button", named(/^Wed 30 Dec, 19:00/))
    hour.focus()
    fireEvent.click(hour)
    expect(chosen()).toEqual([])
    expect(hour).toHaveFocus()
  })

  it("offers nothing before the day after tomorrow", async () => {
    open({
      slots: [1, 2].map((day) => ({
        from: day * DAY + 5 * HOUR,
        to: day * DAY + 13 * HOUR,
      })),
    })
    expect(
      await screen.findByRole("button", named(/^Thu 24 Dec, 19:00/))
    ).toBeInTheDocument()
    await start()
    expect(screen.queryByRole("button", named(/^Thu 24 Dec/))).toBeNull()
    expect(button(/^Fri 25 Dec, 19:00/)).toBeInTheDocument()
  })

  it("takes the time along that was chosen before, and back", async () => {
    open()
    fireEvent.click(
      await screen.findByRole("button", named(/^Sat 26 Dec, 19:00–21:00/))
    )
    click("Choose together")
    expect(chosen()).toEqual(["Take off Sat 26 Dec, 19:00–21:00"])
    click("Set the time now")
    expect(screen.getByLabelText("Date")).toHaveValue("Sat 26 Dec 2026")
  })

  it("asks for a time, and leaves out starts that would end after midnight", async () => {
    const { changes } = open()
    await start()
    click("Start choosing")
    expect(await screen.findByText("Choose at least one time")).toBeVisible()
    await waitFor(() => expect(screen.getByLabelText("Date")).toHaveFocus())
    expect(changes).toEqual([])
    fireEvent.click(screen.getByLabelText("Start"))
    const starts = (await screen.findAllByRole("option")).map(
      (option) => option.textContent
    )
    expect(starts.at(-1)).toContain("22:00")
  })

  it("keeps the times in a draft, and opens one from before there were any", async () => {
    open()
    await start()
    click(/^Sat 26 Dec, 19:00–21:00/)
    await waitFor(() => expect(window.sessionStorage).toHaveLength(1))
    cleanup()
    open()
    await waitFor(() => expect(chosen()).toHaveLength(1))
    cleanup()

    const key = window.sessionStorage.key(0)!
    const draft = JSON.parse(window.sessionStorage.getItem(key)!)
    for (const field of ["together", "times", "without"])
      delete draft.values[field]
    draft.values.note = "Bring cables"
    window.sessionStorage.setItem(key, JSON.stringify(draft))
    open()
    await waitFor(() =>
      expect(screen.getByLabelText(/^Note/)).toHaveValue("Bring cables")
    )
    expect(button("Set the time now")).toHaveAttribute("aria-pressed", "true")
  })

  it("says of a song that the time of its rehearsal is being chosen", async () => {
    open({ polls: [poll] })
    expect(
      await screen.findByRole("checkbox", { name: /Tình Cờ/ })
    ).toHaveAccessibleName(/Time being chosen/)
    cleanup()
    store.dispatch(api.util.resetApiState())
    const again = aPoll([], { songIds: [SONG_ID] })
    openShow({
      path: "/choosing/p/edit",
      polls: [again],
      rehearsals: [aSetRehearsal()],
    })
    expect(
      await screen.findByRole("checkbox", { name: /Tình Cờ/ })
    ).toHaveAccessibleName(/In 1\sother rehearsal$/)
  })

  it("plans another one the same way", async () => {
    open()
    await start()
    click(/^Sat 26 Dec, 19:00–21:00/)
    click("Start choosing")
    fireEvent.click(
      await screen.findByRole("button", { name: "Plan another one" })
    )
    expect(
      await screen.findByRole("button", { name: "Choose together" })
    ).toHaveAttribute("aria-pressed", "true")
    expect(chosen()).toEqual([])
  })
})

describe("one whose time is being chosen", () => {
  const path = "/choosing/p/edit"

  it("asks before it takes off a time with answers, and sends only what is different", async () => {
    const { changes } = openShow({
      path,
      polls: [poll],
      answer: () => json(poll),
    })
    await screen.findByRole("heading", { name: "Edit rehearsal" })
    expect(
      screen.queryByRole("button", { name: "Set the time now" })
    ).toBeNull()
    click("Take off Tue 29 Dec, 19:00–21:00")
    expect(chosen()).toHaveLength(1)
    enterDate(screen.getByLabelText("Date"), "31/12/2026")
    click("Add this time")
    click("Take off Mon 28 Dec, 19:00–21:00")
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent(
      /Mon\s28\sDec, 19:00–21:00\. 1\sother person has answered it\./
    )
    fireEvent.click(within(dialog).getByRole("button", { name: "Take it off" }))
    expect(chosen()).toEqual(["Take off Thu 31 Dec, 19:00–21:00"])
    click("Save changes")
    await screen.findByRole("heading", { name: /saved/i })
    expect(changes[0]).toMatchObject({
      method: "PUT",
      path: "rehearsal-polls/p",
      body: {
        addTimes: [instant(8, 19)],
        removeTimeIds: [ID(5), ID(6)],
        version: 4,
      },
    })
  })

  it("says who has to answer once more when it gets longer", async () => {
    openShow({ path, polls: [poll] })
    fireEvent.click(await screen.findByRole("button", { name: /^3\sh$/ }))
    expect(screen.getByText(/they'll be asked again/)).toBeVisible()
    click(/^1\sh$/)
    expect(screen.queryByText(/they'll be asked again/)).toBeNull()
  })

  it("asks what to do when somebody else has changed it, and loses nothing", async () => {
    const newer = { ...poll, version: 5, location: "Studio B2" }
    const { changes } = openShow({
      path,
      polls: [poll],
      answer: ({ body }) =>
        body.version === 5
          ? json(newer)
          : json(
              {
                status: 409,
                code: "conflict/stale-version",
                title: "Changed",
                current: newer,
              },
              409
            ),
    })
    enterDate(await screen.findByLabelText("Date"), "31/12/2026")
    click("Add this time")
    click("Save changes")
    fireEvent.click(
      await screen.findByRole("button", { name: "Keep my changes" })
    )
    await waitFor(() => expect(changes).toHaveLength(2))
    expect(changes[1].body).toMatchObject({
      addTimes: [instant(8, 19)],
      location: "Studio B2",
      version: 5,
    })
  })

  it("leads to the rehearsal when somebody has set its time meanwhile", async () => {
    const { at: where } = openShow({
      path,
      polls: [poll],
      answer: () =>
        json(
          {
            status: 409,
            code: "poll/closed",
            title: "Closed",
            current: aSetRehearsal({ id: "p" }),
          },
          409
        ),
    })
    enterDate(await screen.findByLabelText("Date"), "31/12/2026")
    click("Save changes")
    await waitFor(() =>
      expect(where().pathname + where().search).toBe(
        "/app/shows/s/rehearsals?answers=p"
      )
    )
  })

  it("says that the time is set to whoever opens an old link", async () => {
    openShow({ path, rehearsals: [aSetRehearsal({ id: "p" })] })
    expect(await screen.findByText("The time is set")).toBeVisible()
    expect(
      screen.getByRole("link", { name: "Edit rehearsal" })
    ).toHaveAttribute("href", "/app/shows/s/rehearsals/p/edit")
  })
})

describe("other times for one that is set", () => {
  const rehearsal = aSetRehearsal()

  it("asks for nothing but times, and says that the old one stands", async () => {
    const { changes } = openShow({
      path: "/r/again",
      rehearsals: [rehearsal],
      answer: () => json({ ...poll, id: "r" }),
    })
    expect(
      await screen.findByRole("heading", { name: "Choose a new time" })
    ).toBeInTheDocument()
    expect(
      screen.getByText(/The old time stands until a new one is set/)
    ).toHaveTextContent("Tue 29 Dec, 19:00–21:00")
    expect(screen.queryByLabelText(/^Place/)).toBeNull()
    expect(screen.queryByRole("checkbox")).toBeNull()
    // The time it has already is no other one.
    enterDate(screen.getByLabelText("Date"), "29/12/2026")
    click("Add this time")
    expect(
      screen.getByText("The rehearsal is at this time already.")
    ).toBeVisible()
    enterDate(screen.getByLabelText("Date"), "31/12/2026")
    click("Start choosing")
    await screen.findByRole("heading", { name: "People can answer now" })
    expect(changes).toEqual([
      {
        method: "PUT",
        path: "rehearsals/r/poll",
        body: { addTimes: [instant(8, 19)], removeTimeIds: [], version: 3 },
      },
    ])
  })

  it("begins with the times that people have suggested", async () => {
    const wish = aPollTime(8, [says("an", "yes", "Minh An")], {
      suggestedBy: { memberId: "an", name: "Minh An" },
    })
    const again = aPoll([wish], { id: "r", state: "asked", answerBy: "" })
    openShow({ path: "/r/again", rehearsals: [{ ...rehearsal, again }] })
    await waitFor(() =>
      expect(chosen()).toEqual(["Take off Thu 31 Dec, 19:00–21:00"])
    )
    expect(screen.getByText("Suggested by Minh An.")).toBeInTheDocument()
  })
})
