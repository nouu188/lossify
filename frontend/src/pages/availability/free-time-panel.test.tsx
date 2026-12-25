import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import type { ComponentProps } from "react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { PersonRefDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { NOW } from "@/lib/overview.fixture"
import {
  aHelp,
  aTime,
  openFreeTime,
} from "@/pages/availability/free-time.fixture"
import { FreeTimePanel } from "@/pages/availability/free-time-panel"
import { json } from "@/test/api"
import { typeTime } from "@/test/fields"
import { en } from "@/test/setup-texts"

const SATURDAY = "2026-12-26"
const MORNING = aTime(SATURDAY, "07:00", "12:00")
const AFTERNOON = aTime(SATURDAY, "13:00", "18:00")
const EVENING = aTime(SATURDAY, "18:00", "22:00")
const AN = { memberId: "an", name: "An" }

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  // What was not saved lives as long as its message.
  act(() => notify.clear())
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function show(
  club: ReturnType<typeof openFreeTime>,
  person?: PersonRefDto,
  props?: Omit<ComponentProps<typeof FreeTimePanel>, "person">
) {
  await club.signIn()
  render(
    <Provider store={store}>
      <FreeTimePanel person={person} {...props} />
      <Toaster />
    </Provider>
  )
  await screen.findByRole("button", { name: /^Sun .*, all day/ })
}
const cell = (part: string) =>
  screen.getByRole("button", { name: new RegExp(`^Sat 26 Dec, ${part}`) })
const saved = () => screen.findByText("Saved")
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }))
/** With a mouse, from the middle of one cell to that of another. */
function drag(from: HTMLElement, to: HTMLElement, { drop = false } = {}) {
  document.elementFromPoint = () => to
  const mouse = { button: 0, pointerId: 1, pointerType: "mouse" }
  fireEvent.pointerDown(from, { ...mouse, clientX: 0, clientY: 0 })
  fireEvent.pointerMove(to, { ...mouse, clientX: 40, clientY: 40 })
  if (drop) fireEvent.keyDown(document.body, { key: "Escape" })
  fireEvent.pointerUp(to, { ...mouse, clientX: 40, clientY: 40 })
  // The browser clicks on what both have in common.
  fireEvent.click(from.closest('[role="grid"]')!, { detail: 1 })
}

describe("the board", () => {
  it("marks an hour, a part of the day and a whole day", async () => {
    const club = openFreeTime()
    await show(club)
    press("Sat 26 Dec, 08:00–09:00")
    press("Sat 26 Dec, evening, 18:00–22:00")
    await waitFor(() =>
      expect(club.hours("me")).toEqual([
        aTime(SATURDAY, "08:00", "09:00"),
        EVENING,
      ])
    )
    expect(cell("morning")).toHaveAttribute("aria-pressed", "mixed")
    expect(cell("evening")).toHaveAttribute("aria-pressed", "true")
    expect(
      screen.getByText("Sat 26 Dec: free 08:00–09:00 and 18:00–22:00.")
    ).toBeInTheDocument()
    press("Sat 26 Dec, all day")
    await waitFor(() =>
      expect(club.hours("me")).toEqual([aTime(SATURDAY, "07:00", "22:00")])
    )
  })

  it("marks a block of days and hours with one stroke, and Undo keeps what came after it", async () => {
    const club = openFreeTime()
    await show(club)
    drag(
      screen.getByRole("button", { name: "Fri 25 Dec, 19:00–20:00" }),
      screen.getByRole("button", { name: "Sat 26 Dec, 20:00–21:00" })
    )
    const both = [
      aTime("2026-12-25", "19:00", "21:00"),
      aTime(SATURDAY, "19:00", "21:00"),
    ]
    await waitFor(() => expect(club.hours("me")).toEqual(both))
    // The end of a stroke is no press. The next one is.
    press("Sat 26 Dec, 08:00–09:00")
    const later = aTime(SATURDAY, "08:00", "09:00")
    await waitFor(() => expect(club.hours("me")).toContainEqual(later))
    expect(await screen.findByText("Changed 2 days")).toBeVisible()
    press("Undo")
    await waitFor(() => expect(club.hours("me")).toEqual([later]))
  })

  it("marks nothing when Escape ends the stroke", async () => {
    const club = openFreeTime()
    await show(club)
    drag(
      screen.getByRole("button", { name: "Fri 25 Dec, 19:00–20:00" }),
      screen.getByRole("button", { name: "Sat 26 Dec, 20:00–21:00" }),
      { drop: true }
    )
    expect(
      screen.getByRole("button", { name: "Sat 26 Dec, 20:00–21:00" })
    ).toHaveAttribute("aria-pressed", "false")
    expect(club.requests.every(({ method }) => method === "GET")).toBe(true)
  })

  it("fills a pale part of the day, clears it, and Undo brings back what stood there first", async () => {
    const part = aTime(SATURDAY, "19:00", "20:30")
    const club = openFreeTime({ me: [part] })
    await show(club)
    expect(cell("evening")).toHaveAttribute("aria-pressed", "mixed")
    fireEvent.click(cell("evening"))
    await waitFor(() => expect(club.hours("me")).toEqual([EVENING]))
    fireEvent.click(cell("evening"))
    await waitFor(() => expect(club.hours("me")).toEqual([]))
    await screen.findByText("Cleared Sat 26 Dec, evening")
    press("Undo")
    await waitFor(() => expect(club.hours("me")).toEqual([part]))
  })

  it("opens the halves of an hour that is free in parts, and from a half the exact times", async () => {
    const time = aTime(SATURDAY, "17:15", "19:00")
    const club = openFreeTime({ me: [time] })
    await show(club)
    const hour = screen.getByRole("button", {
      name: "Sat 26 Dec, 17:00–18:00, free 17:15–19:00, open half hours",
    })
    expect(hour).not.toHaveAttribute("aria-pressed")
    act(() => hour.focus())
    fireEvent.click(hour)
    expect(club.requests.every(({ method }) => method === "GET")).toBe(true)
    const half = screen.getByRole("button", {
      name: "Sat 26 Dec, 17:00–17:30, free 17:15–19:00, change times",
    })
    expect(half).toHaveFocus()
    expect(cell("17:30–18:00")).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(half)
    const dialog = within(await screen.findByRole("dialog"))
    expect(dialog.getByRole("combobox", { name: "From" })).toHaveTextContent(
      "17:15"
    )
    expect(club.hours("me")).toEqual([time])
  })

  it("keeps a row for other hours when its last time goes", async () => {
    const club = openFreeTime({ me: [aTime(SATURDAY, "05:00", "06:00")] })
    await show(club)
    const early = "Sat 26 Dec, 05:00–06:00"
    press(early)
    await waitFor(() => expect(club.hours("me")).toEqual([]))
    expect(screen.getByRole("button", { name: early })).toBeVisible()
  })
})

describe("half hours", () => {
  const rows = () =>
    screen
      .getAllByRole("rowheader")
      .map((row) => row.textContent.trim())
      .filter((hours) => hours.includes(":"))

  it("take the last half hour of an evening away with two presses", async () => {
    const club = openFreeTime({ me: [aTime(SATURDAY, "18:00", "21:00")] })
    await show(club)
    const sent: Promise<unknown>[] = []
    club.refusal = (request) => {
      sent.push(request.clone().json())
      return null
    }
    press("20–21, half hours")
    press("Sat 26 Dec, 20:30–21:00")
    await saved()
    expect(await Promise.all(sent)).toEqual([
      { add: [], remove: [aTime(SATURDAY, "20:30", "21:00")] },
    ])
    expect(club.hours("me")).toEqual([aTime(SATURDAY, "18:00", "20:30")])
  })

  it("stand open where this person has had one since last week, in every week", async () => {
    const club = openFreeTime({
      me: [
        aTime("2026-12-01", "08:30", "10:00"),
        aTime("2026-12-14", "17:30", "22:00"),
      ],
    })
    await show(club)
    expect(rows()).toEqual(["17–17:30", "17:30–18"])
    press("Go to next week")
    expect(rows()).toEqual(["17–17:30", "17:30–18"])
  })

  it("stay when the last one goes, until somebody closes them", async () => {
    const club = openFreeTime({ me: [aTime(SATURDAY, "17:30", "18:00")] })
    await show(club)
    press("Sat 26 Dec, 17:30–18:00")
    await waitFor(() => expect(club.hours("me")).toEqual([]))
    expect(rows()).toEqual(["17–17:30", "17:30–18"])
    press("Sat 26 Dec, 17:30–18:00")
    await waitFor(() => expect(club.hours("me")).toHaveLength(1))
    press("17:30–18, half hours")
    expect(rows()).toEqual([])
  })

  it("open where the reader brings one, and not where one comes from elsewhere", async () => {
    const before = aTime("2026-12-12", "19:30", "20:00")
    const club = openFreeTime({ me: [before] })
    await show(club)
    expect(rows()).toEqual([])
    // It would move the rows under a finger. It is drawn to scale.
    club
      .of("me")
      .slots.push({ id: "late", ...aTime(SATURDAY, "17:30", "18:00") })
    await club.refresh()
    await screen.findByRole("button", {
      name: /^Sat 26 Dec, 17:00–18:00, free 17:30–18:00, open half hours/,
    })
    expect(rows()).toEqual([])
    press("Sat 26 Dec, 08:00–09:00")
    await waitFor(() => expect(club.hours("me")).toHaveLength(3))
    expect(rows()).toEqual([])
    // An evening of two weeks ago.
    press(/^Same as /)
    await waitFor(() => expect(club.hours("me")).toHaveLength(4))
    expect(rows()).toEqual(["19–19:30", "19:30–20"])
    press("Undo")
    await waitFor(() => expect(club.hours("me")).toHaveLength(3))
    expect(rows()).toEqual(["19–19:30", "19:30–20"])
  })

  it("are changed by a stroke that comes back to their closed hour, and Undo brings them back", async () => {
    const half = aTime(SATURDAY, "17:30", "18:00")
    const club = openFreeTime({ me: [half] })
    await show(club)
    press("17:30–18, half hours")
    const hour = cell("17:00–18:00")
    document.elementFromPoint = (x) => (x < 100 ? cell("16:00–17:00") : hour)
    const mouse = { button: 0, pointerId: 1, pointerType: "mouse" }
    fireEvent.pointerDown(hour, { ...mouse, clientX: 100, clientY: 0 })
    for (const clientX of [50, 100])
      fireEvent.pointerMove(hour, { ...mouse, clientX, clientY: 0 })
    fireEvent.pointerUp(hour, { ...mouse, clientX: 100, clientY: 0 })
    await waitFor(() =>
      expect(club.hours("me")).toEqual([aTime(SATURDAY, "17:00", "18:00")])
    )
    expect(await screen.findByText("Changed Sat 26 Dec")).toBeVisible()
    press("Undo")
    await waitFor(() => expect(club.hours("me")).toEqual([half]))
    // No press on one of the halves offers to undo that other change.
    press("17–18, half hours")
    press("Sat 26 Dec, 17:00–17:30")
    await waitFor(() =>
      expect(club.hours("me")).toEqual([aTime(SATURDAY, "17:00", "18:00")])
    )
    press("Sat 26 Dec, 17:00–17:30")
    await waitFor(() => expect(club.hours("me")).toEqual([half]))
    expect(screen.queryByText(/afternoon Sat|Sat .* afternoon/)).toBeNull()
  })

  it("open for noon as well, which keeps its name", async () => {
    const club = openFreeTime()
    await show(club)
    press("Noon 12–13, half hours")
    expect(rows()).toEqual(["Noon 12–12:30", "12:30–13"])
    press("Sat 26 Dec, 12:30–13:00")
    await waitFor(() =>
      expect(club.hours("me")).toEqual([aTime(SATURDAY, "12:30", "13:00")])
    )
    press("Noon 12–12:30, half hours")
    expect(
      screen.getByRole("button", {
        name: "Sat 26 Dec, noon, 12:00–13:00, free 12:30–13:00, open half hours",
      })
    ).toBeVisible()
  })
})

describe("weeks", () => {
  const NEXT = "2026-12-28"

  it("opens on the week that somebody asks for", async () => {
    await openFreeTime().signIn()
    render(
      <Provider store={store}>
        <FreeTimePanel week={NEXT} />
      </Provider>
    )
    expect(
      await screen.findByRole("grid", { name: "Next week, 28 Dec–3 Jan" })
    ).toBeVisible()
  })

  it("opens as usual when the week asked for is not one of the four, and says which one is chosen", async () => {
    const onWeek = vi.fn()
    await show(openFreeTime(), undefined, { week: "2026-12-01", onWeek })
    press("Go to next week")
    expect(onWeek).toHaveBeenCalledExactlyOnceWith(NEXT)
  })

  it("names the week it takes over by its dates from the third one on", async () => {
    const club = openFreeTime({ me: [aTime(NEXT, "18:00", "22:00")] })
    await show(club, undefined, { week: "2027-01-04" })
    press(/^Same as 28\sDec–.?3\sJan$/)
    await waitFor(() => expect(club.hours("me")).toHaveLength(2))
    expect(
      await screen.findByText(/^Added the times of 28\sDec–.?3\sJan$/)
    ).toBeVisible()
  })

  it("clears one of two weeks that are free from the first to the last hour", async () => {
    const both = {
      startsAt: aTime(NEXT, "00:00", "01:00").startsAt,
      endsAt: aTime("2027-01-11", "00:00", "01:00").startsAt,
    }
    const club = openFreeTime({ me: [both] })
    await show(club, undefined, { week: "2027-01-04" })
    press("Clear")
    await waitFor(() =>
      expect(club.hours("me")).toEqual([
        { ...both, endsAt: aTime("2027-01-04", "00:00", "01:00").startsAt },
      ])
    )
  })

  it("takes a week over into the empty ones behind it, and the button stays where it is", async () => {
    const monday = aTime(NEXT, "18:00", "22:00")
    const club = openFreeTime({ me: [monday] })
    await show(club)
    // This week has begun: whoever copied it would leave its first days out.
    expect(screen.queryByRole("button", { name: /^Copy to/ })).toBeNull()
    press("Go to next week")
    expect(
      screen.getByRole("button", { name: /^Next week, .* filled in/ })
    ).toHaveFocus()
    const copy = screen.getByRole("button", {
      name: "Copy to the 2 empty weeks",
    })
    fireEvent.click(copy)
    await waitFor(() =>
      expect(club.hours("me")).toEqual([
        monday,
        aTime("2027-01-04", "18:00", "22:00"),
        aTime("2027-01-11", "18:00", "22:00"),
      ])
    )
    expect(copy).toHaveAttribute("aria-disabled", "true")
    press("Undo")
    await waitFor(() => expect(club.hours("me")).toEqual([monday]))
    expect(copy).not.toHaveAttribute("aria-disabled", "true")
  })

  it("clears only the week on show, and Undo brings it back", async () => {
    const late = aTime(NEXT, "18:00", "22:00")
    const club = openFreeTime({ me: [EVENING, late] })
    await show(club)
    press("Clear")
    await waitFor(() => expect(club.hours("me")).toEqual([late]))
    expect(await screen.findByText("Cleared this week")).toBeVisible()
    press("Undo")
    await waitFor(() => expect(club.hours("me")).toEqual([EVENING, late]))
  })
})

describe("exact times", () => {
  it("were open in a week that is over now, and the board goes on", async () => {
    // The page looks at the clock every minute.
    vi.useFakeTimers({
      now: NOW,
      toFake: ["Date", "setInterval", "clearInterval"],
      shouldAdvanceTime: true,
    })
    await show(openFreeTime())
    press("Sat 26 Dec, set exact times")
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }))
    vi.setSystemTime("2026-12-28T08:00:00+07:00")
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(
      screen.getByRole("button", { name: /^Mon 28 Dec, morning/ })
    ).toBeEnabled()
  })

  const open = async (day: string) => {
    press(new RegExp(`^${day}, set exact times`))
    return within(await screen.findByRole("dialog"))
  }

  it("go to other days as well, next to what is there", async () => {
    const club = openFreeTime({ me: [MORNING] })
    await show(club)
    const dialog = await open("Fri 25 Dec")
    typeTime(dialog.getByRole("combobox", { name: "From" }), "17:30")
    expect(dialog.getByRole("button", { name: "Fri 25 Dec" })).toBeDisabled()
    // Over.
    expect(dialog.getByRole("button", { name: "Mon 21 Dec" })).toBeDisabled()
    fireEvent.click(dialog.getByRole("button", { name: "Sat 26 Dec" }))
    fireEvent.click(dialog.getByRole("button", { name: "Save times" }))
    await waitFor(() =>
      expect(club.hours("me")).toEqual([
        aTime("2026-12-25", "17:30", "22:00"),
        MORNING,
        aTime(SATURDAY, "17:30", "22:00"),
      ])
    )
    press("Undo")
    await waitFor(() => expect(club.hours("me")).toEqual([MORNING]))
  })

  it("say so when a time is over", async () => {
    const club = openFreeTime()
    await show(club)
    const dialog = await open("Today 23 Dec")
    typeTime(dialog.getByRole("combobox", { name: "From" }), "00:00")
    typeTime(dialog.getByRole("combobox", { name: "To" }), "01:00")
    fireEvent.click(dialog.getByRole("button", { name: "Save times" }))
    expect(dialog.getByRole("alert")).toHaveTextContent("That time is over")
    expect(club.hours("me")).toEqual([])
  })

  it("keep the part after midnight", async () => {
    const { startsAt } = aTime(SATURDAY, "22:00", "23:00")
    const { endsAt } = aTime("2026-12-27", "00:00", "01:00")
    const club = openFreeTime({ me: [{ startsAt, endsAt }] })
    await show(club)
    const dialog = await open("Sat 26 Dec")
    expect(dialog.getByRole("combobox", { name: "To" })).toHaveTextContent(
      "24:00"
    )
    typeTime(dialog.getByRole("combobox", { name: "From" }), "21:00")
    fireEvent.click(dialog.getByRole("button", { name: "Save times" }))
    await waitFor(() =>
      expect(club.hours("me")).toEqual([
        { startsAt: aTime(SATURDAY, "21:00", "22:00").startsAt, endsAt },
      ])
    )
  })
})

describe("the reader's own", () => {
  it("loses nothing when an hour is taken out of an evening and the server fails", async () => {
    const evening = aTime(SATURDAY, "18:00", "22:00")
    const club = openFreeTime({ me: [evening] })
    await show(club)
    club.refusal = ({ method }) => (method === "POST" ? json({}, 503) : null)
    fireEvent.click(
      screen.getByRole("button", { name: "Sat 26 Dec, set exact times" })
    )
    const dialog = within(await screen.findByRole("dialog"))
    typeTime(dialog.getByRole("combobox", { name: "To" }), "19:00")
    fireEvent.click(dialog.getByRole("button", { name: "Add another time" }))
    const second = within(dialog.getByRole("group", { name: "Free time 2" }))
    typeTime(second.getByRole("combobox", { name: "From" }), "20:00")
    typeTime(second.getByRole("combobox", { name: "To" }), "22:00")
    fireEvent.click(dialog.getByRole("button", { name: "Save times" }))
    expect(
      await screen.findByText("Couldn't save your free time.")
    ).toBeVisible()
    // Nobody presses "Try again".
    expect(club.hours("me")).toEqual([evening])
  })

  it("keeps what somebody adds to a day while its exact times are open", async () => {
    const club = openFreeTime({ me: [MORNING] })
    await show(club)
    fireEvent.click(
      screen.getByRole("button", { name: "Sat 26 Dec, set exact times" })
    )
    const dialog = within(await screen.findByRole("dialog"))
    const { slots } = club.of("me")
    slots.push({ id: "theirs", ...EVENING })
    club.of("me").help = aHelp(["Tam Lê"], { added: [EVENING] })
    await club.refresh()
    typeTime(dialog.getByRole("combobox", { name: "To" }), "11:00")
    fireEvent.click(dialog.getByRole("button", { name: "Save times" }))
    await waitFor(() =>
      expect(club.hours("me")).toEqual([
        aTime(SATURDAY, "07:00", "11:00"),
        EVENING,
      ])
    )
  })

  it("names only the times that were changed, so that the note about the others stays", async () => {
    const club = openFreeTime({ me: [MORNING, EVENING] })
    club.of("me").help = aHelp(["Tam Lê"], { added: [EVENING] })
    await show(club)
    const sent: Promise<unknown>[] = []
    club.refusal = (request) => {
      sent.push(request.clone().json())
      return null
    }
    fireEvent.click(
      screen.getByRole("button", { name: "Sat 26 Dec, set exact times" })
    )
    const dialog = within(await screen.findByRole("dialog"))
    const first = within(dialog.getByRole("group", { name: "Free time 1" }))
    typeTime(first.getByRole("combobox", { name: "To" }), "11:00")
    fireEvent.click(dialog.getByRole("button", { name: "Save times" }))
    await saved()
    expect(await Promise.all(sent)).toEqual([
      { remove: [aTime(SATURDAY, "11:00", "12:00")], add: [] },
    ])
  })

  it("takes the offer of Undo away with a change that was not saved", async () => {
    const club = openFreeTime()
    club.refusal = () => json({}, 503)
    await show(club)
    press("Weekday evenings")
    expect(
      await screen.findByText("Couldn't save your free time.")
    ).toBeVisible()
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
    )
  })

  it("does not move the board when a tap makes the note go, until its place is off the screen", async () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(160)
    let leaveScreen = () => {}
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(report: (entries: { isIntersecting: boolean }[]) => void) {
          leaveScreen = () => report([{ isIntersecting: false }])
        }
        observe() {}
        disconnect() {}
      }
    )
    const club = openFreeTime({ me: [EVENING] })
    club.of("me").help = aHelp(["Tam Lê"], { added: [EVENING] })
    await show(club)
    const note = screen.getByText("Tam Lê marked free time for you.")
    const box = note.closest<HTMLElement>("[tabindex]")!
    // jsdom does not know it. A browser without it would move the board.
    Object.assign(box.style, { overflowAnchor: "auto" })
    club.of("me").help = null
    fireEvent.click(cell("evening"))
    await waitFor(() => expect(note).not.toBeInTheDocument())
    expect(box.style.minHeight).toBe("160px")
    // No empty place: it would look as if something is missing.
    expect(box).toHaveTextContent("Your changes are saved.")
    expect(club.hours("me")).toEqual([])
    act(leaveScreen)
    expect(box).toBeEmptyDOMElement()
    expect(box.style.minHeight).toBe("")
  })

  it("says aloud that it is saved when the note goes with That's right", async () => {
    const club = openFreeTime({ me: [EVENING] })
    club.of("me").help = aHelp(["Tam Lê"], { added: [EVENING] })
    await show(club)
    fireEvent.click(screen.getByRole("button", { name: "That's right" }))
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((region) => region.textContent === "Saved")
      ).toBe(true)
    )
  })

  it("puts back what was changed, and Undo brings it back with the note about who it was", async () => {
    const club = openFreeTime({ me: [EVENING] })
    club.of("me").help = aHelp(["Tam Lê"], {
      added: [EVENING],
      removed: [MORNING],
    })
    await show(club)
    fireEvent.click(screen.getByRole("button", { name: "Put it back" }))
    await waitFor(() => expect(club.hours("me")).toEqual([MORNING]))
    expect(await screen.findByText("Free time is back as it was")).toBeVisible()
    await waitFor(() =>
      expect(screen.queryByText(/^Tam Lê changed/)).toBeNull()
    )
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(club.hours("me")).toEqual([EVENING]))
    expect(
      await screen.findByText("Tam Lê changed your free time.")
    ).toBeVisible()
  })

  it("does not say that it is back when the server could not do it", async () => {
    const club = openFreeTime({ me: [EVENING] })
    club.of("me").help = aHelp(["Tam Lê"], { added: [EVENING] })
    await show(club)
    club.refusal = () => json({}, 503)
    fireEvent.click(screen.getByRole("button", { name: "Put it back" }))
    expect(
      await screen.findByText("Couldn't save your free time.")
    ).toBeVisible()
    expect(screen.queryByText("Free time is back as it was")).toBeNull()
    club.refusal = null
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(club.hours("me")).toEqual([]))
  })
})

describe("somebody else's", () => {
  it("says whose word it is", async () => {
    const club = openFreeTime({ an: [] })
    await show(club, AN)
    expect(screen.getByText("No free time marked yet")).toBeVisible()
    fireEvent.click(cell("morning"))
    expect(await screen.findByText("Added by Tam Lê")).toBeVisible()
    expect(club.hours("an")).toEqual([MORNING])
    // The note is for An alone.
    expect(screen.queryByRole("button", { name: "That's right" })).toBeNull()
  })

  it("says that they marked it, until an hour of theirs is taken away", async () => {
    const club = openFreeTime({ an: [MORNING, EVENING] })
    await show(club, AN)
    expect(screen.getByText("An marked this")).toBeVisible()
    fireEvent.click(cell("evening"))
    expect(await screen.findByText("Changed by Tam Lê")).toBeVisible()
  })

  it("puts it back from the end of the board, where the keyboard stays", async () => {
    const club = openFreeTime({ an: [AFTERNOON] })
    club.of("an").help = aHelp(["Tam Lê"], { added: [AFTERNOON] })
    await show(club, AN)
    const button = screen.getByRole("button", { name: "Put it back" })
    act(() => button.focus())
    fireEvent.click(button)
    await waitFor(() => expect(club.hours("an")).toEqual([]))
    expect(
      await screen.findByText("An's free time is back as it was")
    ).toBeVisible()
    await waitFor(() => expect(button).not.toBeInTheDocument())
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Clear" })).toHaveFocus()
    )
  })

  it("tells the sheet when there is free time in the next two weeks", async () => {
    const onFilled = vi.fn()
    const club = openFreeTime({
      an: [aTime("2027-01-10", "08:00", "12:00")],
    })
    await show(club, AN, { onFilled })
    await waitFor(() => expect(onFilled).toHaveBeenLastCalledWith(false))
    fireEvent.click(cell("morning"))
    await waitFor(() => expect(onFilled).toHaveBeenLastCalledWith(true))
    await saved()
    fireEvent.click(cell("morning"))
    await waitFor(() => expect(onFilled).toHaveBeenLastCalledWith(false))
  })

  it("gives the reason when it may not be read, and no second try", async () => {
    const club = openFreeTime()
    await club.signIn()
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        json(
          {
            status: 403,
            code: "x",
            title: "x",
            reason: "free-time/only-admins",
          },
          403
        )
      )
    )
    render(
      <Provider store={store}>
        <FreeTimePanel person={AN} />
      </Provider>
    )
    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.core.problems["free-time/only-admins"] as string
    )
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
  })
})
