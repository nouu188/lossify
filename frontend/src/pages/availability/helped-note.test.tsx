import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { FreeTimeHelpDto } from "@/contracts/api"
import { addDaysYmd } from "@/contracts/logic"
import {
  aHelp,
  aTime,
  openFreeTime,
} from "@/pages/availability/free-time.fixture"
import { HelpedNote } from "@/pages/availability/helped-note"
import { json } from "@/test/api"

afterEach(() => {
  cleanup()
  agreed.mockClear()
  vi.unstubAllGlobals()
})

const evenings = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    aTime(`2026-12-${21 + i}`, "18:00", "22:00")
  )
const agreed = vi.fn()
const note = (help: FreeTimeHelpDto, onHome = true) => (
  <Provider store={store}>
    <MemoryRouter>
      <HelpedNote help={help} onHome={onHome} onAgreed={agreed} />
    </MemoryRouter>
    <Toaster />
  </Provider>
)
const right = () => screen.queryByRole("button", { name: "That's right" })
/** Some spaces and dashes do not break. */
const plain = (text: string) =>
  text.replaceAll("\u00a0", " ").replaceAll("\u2060", "")
const line = (text: string | RegExp) =>
  screen.getByText((shown) =>
    typeof text === "string" ? plain(shown) === text : text.test(plain(shown))
  )

it("is gone with the tap, and tells the server which changes were meant", async () => {
  const club = openFreeTime()
  await club.signIn()
  const help = aHelp(["Tam Lê"], { added: evenings(1) })
  const { rerender } = render(note(help))
  expect(screen.getByText("Tam Lê marked free time for you.")).toBeVisible()
  expect(line("Added: Mon 21 Dec evening")).toBeVisible()
  expect(right()).toHaveAccessibleDescription(
    "Tam Lê marked free time for you."
  )
  fireEvent.click(right()!)
  await waitFor(() => expect(right()).toBeNull())
  // The page says it aloud.
  await waitFor(() => expect(agreed).toHaveBeenCalledOnce())
  const [request] = club.requests
  expect(new URL(request.url).pathname).toBe(
    "/api/workspaces/w/availability/agree"
  )
  // Nobody has agreed to what came after that.
  rerender(note({ ...help, at: "2026-12-23T01:05:00.000Z" }))
  expect(right()).toBeVisible()
})

it("comes back when it did not work, and says so", async () => {
  const club = openFreeTime()
  club.refusal = () => json({}, 503)
  await club.signIn()
  render(note(aHelp(["Tam Lê"], { added: evenings(1) })))
  fireEvent.click(right()!)
  expect(await screen.findByText("Couldn't save your free time.")).toBeVisible()
  expect(right()).toBeVisible()
  club.refusal = null
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await waitFor(() => expect(right()).toBeNull())
})

it("asks nobody to agree to days that are not on the screen", () => {
  const { rerender } = render(note(aHelp(["Tam Lê"], { added: evenings(6) })))
  expect(right()).toBeVisible()
  const seven = aHelp(["Tam Lê"], {
    added: evenings(6),
    removed: [aTime("2026-12-28", "07:00", "12:00")],
  })
  rerender(note(seven))
  expect(right()).toBeNull()
  // Part of it would read like all of it.
  expect(screen.queryByText(/^Added/)).toBeNull()
  expect(screen.getByRole("link", { name: "Check it" })).toHaveAttribute(
    "href",
    "/app/me#free-time"
  )
  // Above the board all of them are named.
  rerender(note(seven, false))
  expect(right()).toBeVisible()
  expect(line(/, Sat 26 Dec evening$/)).toBeVisible()
  expect(line("Removed: Mon 28 Dec morning")).toBeVisible()
})

it("says a weekday once for several weeks, also on Home", () => {
  const weekly = Array.from({ length: 4 }, (_, week) =>
    aTime(addDaysYmd("2026-12-28", week * 7), "18:00", "22:00")
  )
  render(note(aHelp(["Tam Lê"], { added: weekly })))
  expect(line("Added for 4 weeks from 28 Dec: Mon evening")).toBeVisible()
  expect(right()).toBeVisible()
})
