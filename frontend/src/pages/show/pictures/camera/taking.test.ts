import { describe, expect, it } from "vitest"

import {
  NOTHING,
  taking,
  whatBecame,
  type Print,
  type Step,
  type Taking,
} from "@/pages/show/pictures/camera/taking"

const print = (...ids: string[]): Print => ({
  pictures: ids.map((id) => ({
    id,
    takenAt: 1,
    files: Promise.resolve({ picture: new Blob(), small: new Blob() }),
  })),
  face: {} as HTMLCanvasElement,
  note: "",
  isKept: false,
  isChosen: false,
  unusable: 0,
  hasTooMany: false,
})
const run = (...steps: Step[]) =>
  steps.reduce<Taking>((state, step) => taking(state, step), NOTHING)
const became = (state: Taking) => whatBecame(state.last!)

describe("taking a picture", () => {
  it("lays the print before the person and tells nobody", () => {
    const state = run(
      { type: "taken", print: print("a") },
      { type: "note", note: "Bàn mixer" },
      { type: "keep", isKept: true }
    )
    expect(state.print).toMatchObject({ note: "Bàn mixer", isKept: true })
    expect(state.last).toBeNull()
  })

  it("says what became of it until the next one is taken", () => {
    const sent = run({ type: "taken", print: print("a") }, { type: "send" })
    expect(sent.print).toBeNull()
    expect(became(sent)).toEqual({ is: "sending" })
    const there = taking(sent, {
      type: "became",
      id: "a",
      now: { is: "there" },
    })
    expect(became(there)).toEqual({ is: "sent", count: 1 })
    expect(taking(there, { type: "taken", print: print("b") }).last).toBeNull()
  })

  it("waits after a while without an answer, and is sent when it comes", () => {
    const late = run(
      { type: "taken", print: print("a") },
      { type: "send" },
      { type: "late" }
    )
    expect(became(late)).toEqual({ is: "waits", count: 1 })
    const there = taking(late, {
      type: "became",
      id: "a",
      now: { is: "there" },
    })
    expect(became(there)).toEqual({ is: "sent", count: 1 })
  })

  it("hears nothing about other pictures, or about one that was dropped", () => {
    const now = { is: "refused" as const }
    const sent = run({ type: "taken", print: print("a") }, { type: "send" })
    expect(became(taking(sent, { type: "became", id: "x", now }))).toEqual({
      is: "sending",
    })
    const dropped = run({ type: "taken", print: print("a") }, { type: "drop" })
    expect(became(taking(dropped, { type: "became", id: "a", now }))).toEqual({
      is: "dropped",
    })
  })

  it("tells the worst of several", () => {
    const steps: Step[] = [
      { type: "taken", print: print("a", "b", "c") },
      { type: "send" },
      { type: "became", id: "a", now: { is: "there" } },
    ]
    expect(became(run(...steps))).toEqual({ is: "sending" })
    const because = { reason: "backstage/max-day" as const }
    const full = run(...steps, {
      type: "became",
      id: "b",
      now: { is: "later", because },
    })
    // How many went, and how many go tomorrow.
    expect(became(full)).toEqual({ is: "full", there: 1, left: 2 })
    expect(
      became(taking(full, { type: "became", id: "c", now: { is: "refused" } }))
    ).toMatchObject({ is: "refused" })
  })

  it("brings a sent one back under a new id, and a dropped one as it was", () => {
    const newId = () => "new"
    const sent = run(
      { type: "taken", print: print("a") },
      { type: "note", note: "x" },
      { type: "send" },
      { type: "undo", newId }
    )
    expect(sent.print).toMatchObject({ note: "x", pictures: [{ id: "new" }] })
    const dropped = run(
      { type: "taken", print: print("a") },
      { type: "drop" },
      { type: "undo", newId }
    )
    expect(dropped.print?.pictures[0].id).toBe("a")
  })

  it("leaves one of several out, and the note stays", () => {
    const face = {} as HTMLCanvasElement
    const { pictures } = print("b", "c")
    const state = run(
      { type: "taken", print: print("a", "b", "c") },
      { type: "note", note: "x" },
      { type: "pictures", pictures, face }
    )
    expect(state.print).toMatchObject({ note: "x", pictures })
    expect(state.print?.face).toBe(face)
  })

  it("gives a print back that this device cannot hold, but not over the next one", () => {
    const left = print("a")
    expect(run({ type: "noRoom", print: left })).toEqual({
      print: left,
      last: null,
      hasNoRoom: true,
    })
    const next = print("b")
    expect(
      run({ type: "taken", print: next }, { type: "noRoom", print: left }).print
    ).toBe(next)
  })
})
