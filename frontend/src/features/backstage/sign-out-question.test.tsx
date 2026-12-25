import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { maySignOut } from "@/features/backstage/ask-before-sign-out"
import { fakeIndexedDb } from "@/features/backstage/fake-indexed-db.fixture"
import { keep } from "@/features/backstage/queue"
import { SignOutQuestion } from "@/features/backstage/sign-out-question"

const files = { picture: new Blob(["big"]), small: new Blob(["small"]) }
const hold = (id: string) =>
  keep(
    { id, userId: "u", spaceId: "s", note: "", takenAt: 1, isKept: false },
    files
  )

beforeEach(() => vi.stubGlobal("indexedDB", fakeIndexedDb().indexedDB))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

it("asks nothing when nothing waits", async () => {
  render(<SignOutQuestion />)
  expect(await maySignOut()).toBe(true)
  expect(screen.queryByRole("dialog")).toBeNull()
})

it.each([
  ["Stay signed in", false],
  ["Sign out", true],
])("says how many pictures would be lost: %s", async (label, goes) => {
  render(<SignOutQuestion />)
  await hold("a")
  await hold("b")
  let answer: Promise<boolean>
  act(() => {
    answer = maySignOut()
  })
  expect(
    await screen.findByRole("dialog", { name: "2 pictures haven't been sent" })
  ).toBeVisible()
  fireEvent.click(screen.getByRole("button", { name: label }))
  expect(await answer!).toBe(goes)
})
