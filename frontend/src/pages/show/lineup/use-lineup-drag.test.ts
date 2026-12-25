import type { DragCancelEvent } from "@dnd-kit/core"
import { renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { SongDto } from "@/contracts/api"
import { buildLineupView } from "@/pages/show/lineup/lineup-view"
import {
  moveInView,
  placeOf,
  sectionDropId,
  useLineupDrag,
} from "@/pages/show/lineup/use-lineup-drag"

const songs = ["a", "b", "c"].map((id) => ({ id, durationSec: 60 }) as SongDto)
const view = buildLineupView(
  [
    { id: "s1", name: "Demo", songIds: ["a", "b"] },
    { id: "s2", name: "Finale", songIds: ["c"] },
    { id: "s3", name: "Encore", songIds: [] },
  ],
  songs
)
const order = (v: typeof view) =>
  v.sections.map((s) => s.songs.map((song) => song.id).join(""))

describe("placeOf", () => {
  it("finds songs and section headings", () => {
    expect(placeOf(view, "b")).toEqual({ sectionIndex: 0, index: 1 })
    expect(placeOf(view, sectionDropId("s3"))).toEqual({
      sectionIndex: 2,
      index: 0,
    })
    expect(placeOf(view, "nope")).toBeNull()
  })
})

describe("moveInView", () => {
  it("moves between sections, into empty ones too, and leaves the original alone", () => {
    expect(
      order(
        moveInView(
          view,
          { sectionIndex: 0, index: 0 },
          { sectionIndex: 1, index: 1 }
        )
      )
    ).toEqual(["b", "ca", ""])
    expect(
      order(
        moveInView(
          view,
          { sectionIndex: 0, index: 1 },
          { sectionIndex: 2, index: 0 }
        )
      )
    ).toEqual(["a", "c", "b"])
    expect(order(view)).toEqual(["ab", "c", ""])
  })
})

describe("the focus after a drag", () => {
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ""
  })
  const letGo = (activatorEvent: Event) => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useLineupDrag(view, vi.fn()))
    result.current.context.onDragCancel?.({
      active: { id: "b" },
      activatorEvent,
    } as DragCancelEvent)
    // The row arrives in its new section after the old one is gone.
    document.body.innerHTML = `<button data-handle-for="a">Move A</button><button data-handle-for="b">Move B</button>`
    vi.runAllTimers()
    return document.activeElement
  }

  it("goes back to the song's handle when the keyboard moved it", () => {
    expect(letGo(new KeyboardEvent("keydown"))).toHaveAttribute(
      "data-handle-for",
      "b"
    )
  })

  it("stays where it is after a drag with the mouse", () => {
    expect(letGo(new MouseEvent("mousedown"))).toBe(document.body)
  })
})
