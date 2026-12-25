import { act, cleanup, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { RehearsalDto, SpaceDto } from "@/contracts/api"
import { HOUR } from "@/contracts/logic"
import type { ProblemReason } from "@/contracts/problems"
import { useRehearsalActions } from "@/pages/show/rehearsals/use-rehearsal-actions"
import { json, stubApi } from "@/test/api"

const rehearsalIn = (hours: number) =>
  ({
    id: "r1",
    startsAt: new Date(Date.now() + hours * HOUR).toISOString(),
    endsAt: new Date(Date.now() + (hours + 2) * HOUR).toISOString(),
    location: "Phòng CLB",
    songIds: [],
    calledMemberIds: ["an"],
  }) as unknown as RehearsalDto

function Page({ rehearsal }: { rehearsal: RehearsalDto }) {
  const space = { id: "s1", name: "Tình Ca" } as SpaceDto
  const actions = useRehearsalActions({
    space,
    songById: new Map(),
    memberById: new Map(),
    onDeleted: () => {},
  })
  return (
    <>
      <button onClick={() => actions.requestDelete(rehearsal)}>Delete</button>
      {actions.dialog}
    </>
  )
}
const open = (rehearsal: RehearsalDto) =>
  render(
    <Provider store={store}>
      <Page rehearsal={rehearsal} />
      <Toaster />
    </Provider>
  )
const press = (name: string) =>
  act(async () => (await screen.findByRole("button", { name })).click())

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  stubApi(() => new Response(null, { status: 204 }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("keeps the cancel message on screen until it is closed", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  open(rehearsalIn(24))
  await press("Delete")
  await press("Cancel rehearsal")
  expect(
    await screen.findByRole("button", { name: "Copy a cancellation message" })
  ).toBeVisible()
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(
    screen.getByRole("button", { name: "Copy a cancellation message" })
  ).toBeVisible()
})

it("says cancel in the question and the news", async () => {
  open(rehearsalIn(24))
  await press("Delete")
  const question = await screen.findByRole("dialog")
  expect(question).toHaveAccessibleName(/^Cancel the .* rehearsal\?$/)
  await press("Cancel rehearsal")
  expect(await screen.findByText(/^Cancelled the/)).toBeVisible()
})

it("does not ask or offer a message for a rehearsal that is over", async () => {
  open(rehearsalIn(-24))
  await press("Delete")
  expect(await screen.findByText(/^Deleted the/)).toBeVisible()
  expect(
    screen.queryByRole("button", { name: "Copy a cancellation message" })
  ).toBeNull()
})

const answer = (status: number, reason: ProblemReason) =>
  stubApi(() => json({ status, code: "x", title: "x", reason }, status))

it.each([
  [
    404,
    "not-found",
    "This isn't available any more, or you don't have access to it.",
  ],
  [403, "show/over", "This show is over. Only a club admin can do this."],
] as const)(
  "reports nothing as cancelled when the server says no (%i)",
  async (status, reason, said) => {
    answer(status, reason)
    open(rehearsalIn(24))
    await press("Delete")
    await press("Cancel rehearsal")
    expect(await screen.findByText(said)).toBeVisible()
    expect(screen.queryByText(/^Cancelled the/)).toBeNull()
    expect(
      screen.queryByRole("button", { name: "Copy a cancellation message" })
    ).toBeNull()
    expect(
      screen.queryByRole("button", { name: "Cancel rehearsal" })
    ).toBeNull()
  }
)

it("still counts as done when somebody else cancelled it first", async () => {
  answer(404, "rehearsal/not-here")
  open(rehearsalIn(24))
  await press("Delete")
  await press("Cancel rehearsal")
  expect(await screen.findByText(/^Cancelled the/)).toBeVisible()
})
