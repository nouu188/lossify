import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { openClub } from "@/pages/club/club.fixture"
import { json } from "@/test/api"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const club = {
  id: "w",
  name: "Lossless",
  timezone: "Asia/Ho_Chi_Minh",
  parts: ["Vocals"],
  invite: null,
  showAdminsInvite: false,
  ask: null,
}
const ai = {
  configured: true,
  enabled: false,
  consentedAt: null,
  excluded: false,
}

it("shows name, clock, parts and AI, with a report to read even while AI is off", async () => {
  openClub("admin", "/app/club/settings#ai", {
    "/workspaces/w": () => json(club),
    "/ai": () => json(ai),
    "/ai/reports": () =>
      json([
        {
          id: "r1",
          reason: "wrong",
          text: "The key was wrong.",
          createdAt: new Date().toISOString(),
        },
      ]),
  })
  expect(await screen.findByText("Ho Chi Minh City")).toBeVisible()
  expect(screen.getByRole("button", { name: "Rename" })).toBeVisible()
  expect(await screen.findByText("The key was wrong.")).toBeVisible()
  // The overview links here.
  await waitFor(() =>
    expect(document.activeElement).toHaveAttribute("id", "ai")
  )
})

it("lets coordinators invite people with one switch", async () => {
  let saved = club
  openClub("admin", "/app/club/settings", {
    "/workspaces/w": async (request) => {
      if (request.method === "PATCH")
        saved = { ...saved, ...((await request.json()) as object) }
      return json(saved)
    },
    "/ai": () => json(ai),
  })
  const choice = await screen.findByRole("switch", {
    name: "Show admins can invite people",
  })
  expect(choice).not.toBeChecked()
  fireEvent.click(choice)
  expect(
    await screen.findByText("Show admins can now invite people")
  ).toBeVisible()
  expect(saved.showAdminsInvite).toBe(true)
  await waitFor(() => expect(choice).toBeChecked())
})

it("lets only admins add backstage pictures with one switch", async () => {
  let saved = { ...club, membersAddPictures: true }
  openClub("admin", "/app/club/settings", {
    "/workspaces/w": async (request) => {
      if (request.method === "PATCH")
        saved = { ...saved, ...((await request.json()) as object) }
      return json(saved)
    },
    "/ai": () => json(ai),
  })
  const choice = await screen.findByRole("switch", {
    name: "Everyone in a show can add pictures",
  })
  expect(choice).toBeChecked()
  fireEvent.click(choice)
  expect(
    await screen.findByText("Only admins can add pictures now")
  ).toBeVisible()
  expect(saved.membersAddPictures).toBe(false)
  await waitFor(() => expect(choice).not.toBeChecked())
})
