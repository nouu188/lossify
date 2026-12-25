import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import SuggestTimeDialog from "@/components/shared/suggest-time-dialog"
import { Toaster } from "@/components/ui/toast"
import type { RehearsalPollDto } from "@/contracts/api"
import { NOW } from "@/lib/overview.fixture"
import { aPoll, aPollTime } from "@/lib/polls.fixture"
import { json, stubApi } from "@/test/api"
import { enterDate } from "@/test/fields"

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  store.dispatch(api.util.resetApiState())
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** For a rehearsal that is set. `saved`: what the server makes of it. */
const open = (saved: RehearsalPollDto["state"]) => {
  const onOpenChange = vi.fn()
  stubApi((request) =>
    json(
      request.method === "POST" ? aPoll([aPollTime(8)], { state: saved }) : {}
    )
  )
  render(
    <Provider store={store}>
      <SuggestTimeDialog
        open
        onOpenChange={onOpenChange}
        id="p"
        spaceId="s"
        minutes={120}
        times={[aPollTime(5)]}
        poll={null}
        fallbackFocus={() => null}
      />
      <Toaster />
    </Provider>
  )
  return onOpenChange
}
const send = () =>
  fireEvent.click(screen.getByRole("button", { name: "Suggest this time" }))

it("leads to the day that is missing", () => {
  open("asked")
  send()
  expect(screen.getByLabelText("Date")).toHaveFocus()
})

it.each([
  ["asked", /Show admins will see it on Home/],
  // Somebody has begun to choose again with everybody while the dialog was open.
  ["open", "Your time was added"],
] as const)("says who reads it now: %s", async (state, words) => {
  const onOpenChange = open(state)
  enterDate(screen.getByLabelText("Date"), "31/12/2026")
  send()
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  expect(await screen.findByText(words)).toBeInTheDocument()
})
