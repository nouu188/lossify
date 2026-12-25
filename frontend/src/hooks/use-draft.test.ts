import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { discardDraft, readDraft, useDraft } from "@/hooks/use-draft"

const KEY = "test.draft.key"
const stored = () => window.sessionStorage.getItem(`Lossify.draft.${KEY}`)

describe("useDraft", () => {
  beforeEach(() => window.sessionStorage.clear())
  afterEach(() => window.sessionStorage.clear())

  it("writes nothing while disabled (an untouched form leaves no draft)", () => {
    renderHook(() => useDraft(KEY, { title: "clean" }, false))
    expect(stored()).toBeNull()
  })

  it("writes the value while enabled (dirty)", () => {
    const { rerender } = renderHook(({ v, on }) => useDraft(KEY, v, on), {
      initialProps: { v: { title: "a" }, on: true },
    })
    expect(readDraft(KEY)).toEqual({ title: "a" })
    rerender({ v: { title: "ab" }, on: true })
    expect(readDraft(KEY)).toEqual({ title: "ab" })
  })

  it("restores a stored draft at mount and clear() removes it", () => {
    window.sessionStorage.setItem(
      `Lossify.draft.${KEY}`,
      JSON.stringify({ title: "kept" })
    )
    const { result } = renderHook(() =>
      useDraft(KEY, { title: "defaults" }, false)
    )
    expect(result.current.restored).toEqual({ title: "kept" })
    act(() => result.current.clear())
    expect(result.current.restored).toBeNull()
    expect(stored()).toBeNull()
  })

  it("does not give one person's draft to the next, even in a tab that was open all along", () => {
    window.localStorage.setItem("Lossify.person.v1", "tam")
    const { result } = renderHook(() => useDraft(KEY, "a private reason", true))
    window.localStorage.setItem("Lossify.person.v1", "minh")
    expect(result.current.restored).toBeNull()
    expect(readDraft(KEY)).toBeNull()
    window.localStorage.setItem("Lossify.person.v1", "tam")
    expect(readDraft(KEY)).toBe("a private reason")
    window.localStorage.clear()
  })

  it("a stored draft under another key is never read", () => {
    window.sessionStorage.setItem(
      `Lossify.draft.${KEY}.v1`,
      JSON.stringify({ title: "old" })
    )
    const { result } = renderHook(() =>
      useDraft(`${KEY}.v2`, { title: "now" }, false)
    )
    expect(result.current.restored).toBeNull()
  })
})

describe("discardDraft", () => {
  it("removes the draft for a key and ignores a null key", () => {
    window.sessionStorage.setItem(`Lossify.draft.${KEY}`, "{}")
    discardDraft(KEY)
    expect(stored()).toBeNull()
    expect(() => discardDraft(null)).not.toThrow()
  })
})
