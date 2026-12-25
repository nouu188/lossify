import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import type { ClubEventDto } from "@/contracts/api"
import { openClub } from "@/pages/club/club.fixture"
import { json } from "@/test/api"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const joined = (name: string, day: number): ClubEventDto => ({
  id: name,
  at: `2025-11-${String(day).padStart(2, "0")}T05:00:00.000Z`,
  kind: "member-joined",
  actorName: name,
  actorIsYou: false,
  subject: null,
  spaceId: null,
  showName: null,
  changes: [],
  count: null,
  via: "link",
})
const asked = (request: Request) =>
  Object.fromEntries(new URL(request.url).searchParams)
const open = (
  answer: (query: Record<string, string>) => Response,
  path = "/app/club/history"
) =>
  openClub("admin", path, { "/history": (request) => answer(asked(request)) })

it("shows older entries under the others and goes on at the first of them", async () => {
  open(({ before }) =>
    before
      ? json({ events: [joined("Linh", 3)], next: null })
      : json({ events: [joined("An", 9), joined("Bình", 9)], next: "b" })
  )
  fireEvent.click(await screen.findByRole("button", { name: "Show older" }))
  await screen.findByText("Linh")
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(2)
  await waitFor(() =>
    expect(document.activeElement).toHaveTextContent(/Linh joined/)
  )
  expect(screen.queryByRole("button", { name: "Show older" })).toBeNull()
  expect(
    screen.getByText("That's everything from the past year.")
  ).toBeVisible()
})

it("leaves out what a newer server writes down and this page has no words for", async () => {
  const unheard = {
    ...joined("Linh", 9),
    kind: "unheard-of",
  } as unknown as ClubEventDto
  open(() => json({ events: [unheard, joined("An", 9)], next: null }))
  await screen.findByText("An")
  expect(document.querySelectorAll("[data-entry]")).toHaveLength(1)
})

it("keeps what is there when older entries cannot load", async () => {
  open(({ before }) =>
    before
      ? json({ status: 404 }, 404)
      : json({ events: [joined("An", 9)], next: "b" })
  )
  fireEvent.click(await screen.findByRole("button", { name: "Show older" }))
  expect(await screen.findByRole("button", { name: "Try again" })).toBeVisible()
  expect(screen.getByText("An")).toBeVisible()
})

it("keeps the filter in the address, and asks the server for that group", async () => {
  const { router } = open(({ group }) =>
    json({ events: group ? [] : [joined("An", 9)], next: null })
  )
  await screen.findByText("An")
  fireEvent.click(screen.getByRole("button", { name: "Shows" }))
  expect(await screen.findByText("Nothing about shows yet")).toBeVisible()
  expect(router.state.location.search).toBe("?group=shows")
  fireEvent.click(screen.getByRole("button", { name: "Show everything" }))
  await screen.findByText("An")
  expect(router.state.location.search).toBe("")
})

it("says once that nothing is written down yet, without filters that would say something else", async () => {
  open(() => json({ events: [], next: null }))
  expect(await screen.findByText("No changes yet")).toBeVisible()
  expect(screen.queryByRole("button", { name: "People" })).toBeNull()
})

it("opens with the filter of a link and ignores one that does not exist", async () => {
  const groups: (string | undefined)[] = []
  const answer = ({ group }: Record<string, string>) => {
    groups.push(group)
    return json({ events: [joined("An", 9)], next: null })
  }
  open(answer, "/app/club/history?group=people")
  await screen.findByText("An")
  cleanup()
  open(answer, "/app/club/history?group=nonsense")
  await screen.findByText("An")
  expect(groups).toEqual(["people", undefined])
})
