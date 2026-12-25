import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { useListRehearsalsQuery } from "@/app/api/endpoints/rehearsals"
import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { RehearsalDto } from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import { RehearsalRow } from "@/pages/show/rehearsals/rehearsal-row"
import type { RowContext } from "@/pages/show/rehearsals/row-context"
import { json, stubApi } from "@/test/api"

type Reply = RehearsalDto["replies"][number]

const NOW = Date.now()
const NOTE = "Ốm, phải đi khám"
let requests: Request[]

function Rows() {
  const { data = [] } = useListRehearsalsQuery("s")
  const ctx = {
    now: NOW,
    showName: "Tình Ca",
    lineupIds: [],
    songById: new Map(),
    memberById: new Map(),
    showNames: new Map(),
    slotsByMember: null,
    answers: { open: null, toggle() {} },
    manage: null,
  } as unknown as RowContext
  return (
    <ul>
      {data.map((r) => (
        <RehearsalRow key={r.id} rehearsal={r} ctx={ctx} />
      ))}
    </ul>
  )
}

function open(
  hours: number,
  { called = true, ...reply }: Partial<Reply> & { called?: boolean } = {}
) {
  const start = NOW + hours * HOUR
  let kept = NOTE
  const rehearsal = (note: string) => ({
    id: "r",
    spaceId: "s",
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 2 * HOUR).toISOString(),
    location: "Phòng CLB",
    note: "",
    fullCast: false,
    songIds: [],
    calledMemberIds: called ? ["me"] : [],
    replies: [{ memberId: "me", reply: "no", note, setBy: null, ...reply }],
    previous: null,
  })
  requests = stubApi((request) => {
    if (request.url.endsWith("/api/me"))
      return json({
        user: { id: "u" },
        memberships: [{ workspaceId: "w", memberId: "me" }],
      })
    if (request.method === "GET") return json([rehearsal(kept)])
    kept = ""
    return json(rehearsal(kept))
  })
  render(
    <Provider store={store}>
      <MemoryRouter>
        <Rows />
      </MemoryRouter>
      <Toaster />
    </Provider>
  )
}

beforeEach(() => void store.dispatch(api.util.resetApiState()))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it.each([
  ["that has been", -DAY / HOUR, true],
  ["that does not need them any more", 24, false],
])(
  "lets somebody delete their reason at a rehearsal %s",
  async (_, hours, called) => {
    open(hours, { called })
    expect(await screen.findByText(`Your note: “${NOTE}”`)).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Delete note" }))
    expect(await screen.findByText("Deleted your note")).toBeVisible()
    await waitFor(() => expect(screen.queryByText(/^Your note/)).toBeNull())
    // The button went with the note, and the keyboard goes on from the same rehearsal.
    expect(screen.getByRole("heading", { level: 3 })).toHaveFocus()
    const [deleted] = requests.filter((r) => r.method === "DELETE")
    expect(new URL(deleted.url).pathname).toBe(
      "/api/spaces/s/rehearsals/r/me/note"
    )
  }
)

it("offers it once: ahead, the answer itself can be changed", async () => {
  open(24)
  expect(await screen.findByText(`“${NOTE}”`)).toBeVisible()
  expect(screen.queryByRole("button", { name: "Delete note" })).toBeNull()
})

it("leaves out a time that somebody else wrote down", async () => {
  open(-24, { setBy: { memberId: "tam", name: "Tam Lê" } })
  await screen.findByText("Phòng CLB")
  expect(screen.queryByText(/^Your note/)).toBeNull()
})
