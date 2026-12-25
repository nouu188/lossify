import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { SpaceDto } from "@/contracts/api"
import type { OrderSong } from "@/pages/show/setlist/running-order"
import { SetlistSheet } from "@/pages/show/setlist/setlist-sheet"

vi.mock("@/hooks/use-format", () => ({
  useFormat: () => ({ time: () => "19:30", fullDate: () => "Sat 20 Dec 2026" }),
}))

const space = {
  name: "Acoustic Night",
  venue: "",
  eventAt: "2026-12-20T12:30:00.000Z",
  cover: { ink: "jade", motif: "moon" },
} as SpaceDto
const song = (over: Partial<OrderSong>) =>
  ({
    id: "a",
    number: 1,
    title: "Tình Cờ",
    artist: "",
    tone: "C",
    toneChange: null,
    tempo: null,
    meter: null,
    durationSec: 200,
    notes: "",
    parts: [],
    ...over,
  }) as OrderSong
const show = (songs: OrderSong[], tempo = true) =>
  render(
    <SetlistSheet
      space={space}
      order={[{ id: "1", name: "Demo", songs }]}
      options={{
        textSize: "medium",
        people: true,
        keys: true,
        tempo,
        notes: true,
      }}
    />
  )

afterEach(cleanup)

describe("SetlistSheet", () => {
  it("has a tempo column as soon as one song has a tempo", () => {
    show([song({ tempo: 92, meter: "6/8" }), song({ id: "b", number: 2 })])
    expect(screen.getByText("Tempo")).toBeInTheDocument()
    expect(screen.getAllByText("92").length).toBeGreaterThan(0)
  })

  it("says nothing about tempo when no song has one, or when it is switched off", () => {
    show([song({})])
    expect(screen.queryByText("Tempo")).not.toBeInTheDocument()
    cleanup()
    show([song({ tempo: 92 })], false)
    expect(screen.queryByText("Tempo")).not.toBeInTheDocument()
    expect(screen.queryByText("92")).not.toBeInTheDocument()
  })
})
