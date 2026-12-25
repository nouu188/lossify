import { act, cleanup, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { openClub } from "@/pages/club/club.fixture"
import { json } from "@/test/api"
import { marked, unmarked } from "@/test/marks"
import { en } from "@/test/setup-texts"
import { putTexts } from "@/texts"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const event = {
  id: "1",
  at: "2025-11-09T05:00:00.000Z",
  kind: "show-created",
  actorName: "An",
  actorIsYou: false,
  subject: "Đêm nhạc",
  spaceId: null,
  showName: null,
  changes: [],
  count: null,
  via: null,
}

it("leaves nothing on the page but names when all texts come from the catalogue", async () => {
  act(() => putTexts("en", marked(en)))
  openClub("admin", "/app/club/history", {
    "/history": () => json({ events: [event], next: null }),
  })
  await screen.findByText(/Đêm nhạc/)
  expect(unmarked(document.body)).toEqual(["Lossless"])
})
