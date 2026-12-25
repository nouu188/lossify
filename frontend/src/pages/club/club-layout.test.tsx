import { cleanup, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { anOverview } from "@/lib/overview.fixture"
import { openClub } from "@/pages/club/club.fixture"
import { json } from "@/test/api"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const answers = {
  "/overview": () => json(anOverview([])),
  "/workspaces/w": () =>
    json({ id: "w", name: "Lossless", parts: [], invite: null }),
}
const tabs = async () => {
  await screen.findByRole("heading", { level: 1, name: "Lossless" })
  return screen
    .getAllByRole("link")
    .flatMap((link) => (link.closest("nav") ? [link.textContent] : []))
}

it("has five tabs for club admins and says in the title which one is open", async () => {
  openClub("admin", "/app/club/people", answers)
  expect(await tabs()).toEqual([
    "Overview",
    "People",
    "Charts",
    "History",
    "Settings",
  ])
  expect(screen.getByRole("link", { name: "People" })).toHaveAttribute(
    "aria-current",
    "page"
  )
  await waitFor(() => expect(document.title).toBe("People, Lossless · Lossify"))
})

it("has three for people who run a show, and a way on from a tab that is not theirs", async () => {
  const { router, requests } = openClub(
    "coordinator",
    "/app/club/history",
    answers
  )
  expect(await tabs()).toEqual(["Overview", "People", "Charts"])
  screen.getByRole("link", { name: "Open the overview" }).click()
  await waitFor(() => expect(router.state.location.pathname).toBe("/app/club"))
  expect(requests.some(({ url }) => url.includes("/history"))).toBe(false)
})

it("shows members nothing and asks the server for nothing", async () => {
  const { requests } = openClub("member", "/app/club", answers)
  expect(
    await screen.findByText(/for club admins and show admins/)
  ).toBeInTheDocument()
  expect(requests.map(({ url }) => new URL(url).pathname)).toEqual(["/api/me"])
})
