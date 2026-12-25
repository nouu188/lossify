import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { StillToDo } from "@/pages/show/lineup/still-to-do"
import type { Todo } from "@/pages/show/lineup/todos"

const TODOS: Todo[] = [
  {
    key: "unassigned",
    title: "2 songs need people",
    why: "Tap one.",
    songIds: ["a", "b"],
    urgency: 0.4,
    action: { kind: "cast" },
  },
  {
    key: "missing-links",
    title: "1 song without key",
    why: "Add it.",
    urgency: 0.6,
    songIds: ["a"],
  },
  {
    key: "not-rehearsed",
    title: "3 songs in no upcoming rehearsal",
    why: "Plan it.",
    urgency: 0.8,
    songIds: ["a"],
    action: { kind: "rehearse" },
  },
  {
    key: "voice",
    title: "Lan sings 3 in a row",
    why: "A break helps.",
    urgency: Infinity,
    songIds: ["b"],
  },
]

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup({
  phone = true,
  picked,
  todos = TODOS,
}: { phone?: boolean; picked?: Todo; todos?: Todo[] } = {}) {
  vi.stubGlobal("matchMedia", () => ({
    matches: phone,
    addEventListener() {},
    removeEventListener() {},
  }))
  const onPick = vi.fn()
  const onCast = vi.fn()
  render(
    <MemoryRouter>
      <StillToDo
        sid="s"
        showName="Show"
        todos={todos}
        picked={picked}
        lead={picked ?? todos[0]}
        onPick={onPick}
        onCast={onCast}
      />
    </MemoryRouter>
  )
  return { onPick, onCast }
}
/** The items, not their buttons. */
const labels = () =>
  screen
    .queryAllByRole("button", { name: /song|sings/ })
    .map((b) => b.textContent)
    .filter((text) => !text?.startsWith("Show"))

describe("StillToDo", () => {
  it("shows the two most urgent items on a phone and the others on request", () => {
    setup()
    expect(labels()).toEqual(["2 songs need people", "1 song without key"])
    fireEvent.click(screen.getByRole("button", { name: "2 more" }))
    expect(labels()).toHaveLength(4)
  })

  it("folds away what can wait", () => {
    setup({ todos: TODOS.map((t, i) => ({ ...t, urgency: i + 0.5 })) })
    expect(labels()).toEqual(["2 songs need people"])
    expect(screen.getByRole("button", { name: "3 more" })).toBeInTheDocument()
  })

  it("starts casting with one tap", () => {
    const { onCast, onPick } = setup()
    fireEvent.click(screen.getByRole("button", { name: "Choose who plays" }))
    expect(onCast).toHaveBeenCalledOnce()
    expect(onPick).not.toHaveBeenCalled()
  })

  it("gives way to the songs of a picked item, and leads back to all of them", () => {
    const { onPick } = setup({ picked: TODOS[3] })
    expect(screen.getByText("Lan sings 3 in a row")).toBeInTheDocument()
    expect(screen.getByText("A break helps.")).toBeInTheDocument()
    expect(labels()).toEqual([])
    fireEvent.click(screen.getByRole("button", { name: "Show all songs" }))
    expect(onPick).toHaveBeenCalledExactlyOnceWith(null)
  })

  it("shows every item on a laptop", () => {
    const { onPick } = setup({ phone: false })
    expect(labels()).toHaveLength(4)
    fireEvent.click(screen.getByRole("button", { name: "2 songs need people" }))
    expect(onPick).toHaveBeenCalledExactlyOnceWith("unassigned")
  })

  it("leads to the people without free time, next to the reminder for them", () => {
    setup({
      phone: false,
      picked: {
        key: "no-free-time",
        title: "1 person hasn't marked free time",
        why: "An.",
        urgency: 0.5,
        songIds: [],
        action: { kind: "remind", names: ["An"] },
      },
    })
    expect(
      screen.getByRole("button", { name: /reminder$/ })
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "See who" })).toHaveAttribute(
      "href",
      "/app/shows/s/people?only=free"
    )
  })
})
