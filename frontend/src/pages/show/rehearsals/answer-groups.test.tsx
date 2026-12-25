import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { authApi } from "@/app/api/endpoints/auth"
import {
  rehearsalsApi,
  useListRehearsalsQuery,
} from "@/app/api/endpoints/rehearsals"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { MeDto, RehearsalDto, SpaceMemberDto } from "@/contracts/api"
import { AnswerGroups } from "@/pages/show/rehearsals/answer-groups"
import { json, stubApi } from "@/test/api"
import { press, typeTime } from "@/test/fields"
import { inVietnamese } from "@/test/languages"

type Replies = RehearsalDto["replies"]

const TAM = { memberId: "tam", name: "Tam Lê" }
const NAMES = {
  an: "Minh An",
  ngan: "Nguyễn Ngân",
  thu: "Hà Thu",
  tam: "Tam Lê",
}
const memberById = new Map(
  Object.entries(NAMES).map(([memberId, name]) => [
    memberId,
    { memberId, name, avatarUrl: null } as unknown as SpaceMemberDto,
  ])
)

/** What the server has. */
let replies: Replies
/** While it is set, the server answers nothing, and then fails. */
let down: Promise<void> | null
let writes: { url: string; body: unknown }[]
/** The time and place that each answer was given for. */
let answered: unknown[]
/** The server has forgotten what was there before. */
let forgotten: boolean
const rehearsal = () =>
  ({
    id: "r1",
    spaceId: "s1",
    startsAt: "2026-12-25T12:00:00.000Z",
    endsAt: "2026-12-25T14:00:00.000Z",
    location: "Phòng CLB",
    songIds: [],
    calledMemberIds: Object.keys(NAMES),
    replies,
  }) as unknown as RehearsalDto

interface Listed {
  isOver?: boolean
  mayWriteDown?: boolean
}
function List({ isOver = false, mayWriteDown = true }: Listed) {
  const { data } = useListRehearsalsQuery("s1")
  return data ? (
    <AnswerGroups
      rehearsal={data[0]}
      memberById={memberById}
      notFree={["thu"]}
      slotsByMember={new Map()}
      showName="Tình Ca"
      now={NOW.getTime()}
      isOver={isOver}
      mayWriteDown={mayWriteDown}
    />
  ) : null
}
const open = async (list: Listed = {}) => {
  const router = createMemoryRouter([
    { path: "*", element: <List {...list} /> },
  ])
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  await screen.findByRole("heading", { name: /^Coming/ })
}
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const groupOf = (name: string) =>
  within(button(new RegExp(name)).closest("section")!).getByRole("heading")
    .textContent
/** With the finger or the mouse. A click that comes from a key counts as no press at all. */
const choose = async (name: string, answer: string, byKey = false) => {
  fireEvent.click(button(new RegExp(name)))
  fireEvent.click(await screen.findByRole("menuitemradio", { name: answer }), {
    detail: byKey ? 0 : 1,
  })
}
/** What the select offers at 19:20 of a rehearsal from 19:00 to 21:00. */
const NOW = new Date("2026-12-25T12:20:00.000Z")

beforeEach(async () => {
  vi.setSystemTime(NOW)
  down = null
  writes = []
  answered = []
  forgotten = false
  replies = [
    { memberId: "tam", reply: "yes", note: "", setBy: null },
    { memberId: "an", reply: "yes", note: "", setBy: null },
    { memberId: "ngan", reply: "late", note: "Class ends 19:00", setBy: null },
  ]
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }))
  stubApi(async (request) => {
    if (request.method === "GET") return json([rehearsal()])
    if (down) {
      await down
      return json({ type: "about:blank", status: 500 }, 500)
    }
    const { url } = request
    const { startsAt, endsAt, location, ...body } = await request.json()
    if (startsAt) answered.push({ startsAt, endsAt, location })
    writes.push({ url: url.replace(/.*\/replies/, ""), body })
    if (url.endsWith("/restore") && forgotten)
      return json(
        {
          type: "about:blank",
          status: 404,
          code: "not-found",
          reason: "too-late-to-undo",
        },
        404
      )
    if (url.endsWith("/restore")) {
      replies = [
        ...replies.filter((r) => r.memberId !== "an"),
        { memberId: "an", reply: "yes", note: "", setBy: null },
      ]
      return json(rehearsal())
    }
    const memberId = url.split("/").at(-1)!
    replies = [
      ...replies.filter((r) => r.memberId !== memberId),
      { memberId, ...body, setBy: TAM },
    ]
    return json({
      rehearsal: rehearsal(),
      undoId: `undo ${writes.length}`,
    })
  })
  const me = {
    user: { id: "u" },
    memberships: [{ workspaceId: "w", memberId: "tam" }],
  } as unknown as MeDto
  await act(
    async () =>
      void (await store.dispatch(
        authApi.util.upsertQueryData("getMe", undefined, me)
      ))
  )
})
afterEach(() => {
  cleanup()
  act(() => void store.dispatch(rehearsalsApi.util.resetApiState()))
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("AnswerGroups", () => {
  it("writes down an answer, says so, and takes it back", async () => {
    await open()
    expect(groupOf("Minh An")).toBe("Coming 2")
    await choose("Minh An", "Can't come")
    await waitFor(() => expect(groupOf("Minh An")).toBe("Can't come 1"))
    expect(button(/Minh An/)).toHaveTextContent("Added by you")
    await waitFor(() => expect(button(/Minh An/)).toHaveFocus())
    expect(await screen.findByText("Minh An: can't come")).toBeVisible()

    // So that an answer to a time that has moved since is not written down.
    const { startsAt, endsAt, location } = rehearsal()
    expect(answered).toEqual([{ startsAt, endsAt, location }])

    fireEvent.click(button("Undo"))
    await waitFor(() => expect(groupOf("Minh An")).toBe("Coming 2"))
    await waitFor(() =>
      expect(writes).toEqual([
        { url: "/an", body: { reply: "no", note: "" } },
        { url: "/an/restore", body: { undoId: "undo 1" } },
      ])
    )
    expect(button(/Minh An/)).not.toHaveTextContent("Added by you")
  })

  it("says when it is too late to undo, and leaves the answer as it is", async () => {
    forgotten = true
    await open()
    await choose("Minh An", "Can't come")
    await waitFor(() => expect(groupOf("Minh An")).toBe("Can't come 1"))
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(await screen.findByText(/^It's too late to undo this/)).toBeVisible()
    expect(groupOf("Minh An")).toBe("Can't come 1")
  })

  it("says it in Vietnamese as well", async () => {
    forgotten = true
    await open()
    await inVietnamese()
    await choose("Minh An", "Không đến được")
    await waitFor(() => expect(groupOf("Minh An")).toBe("Không đến được 1"))
    fireEvent.click(await screen.findByRole("button", { name: "Hoàn tác" }))
    expect(
      await screen.findByText("Đã quá lâu, không hoàn tác được nữa.")
    ).toBeVisible()
  })

  it("goes on with the next name of the group when the keyboard chose", async () => {
    await open()
    await choose("Minh An", "Can't come", true)
    await waitFor(() => expect(groupOf("Minh An")).toBe("Can't come 1"))
    await waitFor(() => expect(button(/Tam Lê/)).toHaveFocus())
    // The last one of a group: there is nobody left to go on with.
    await choose("Hà Thu", "Coming", true)
    await waitFor(() => expect(groupOf("Hà Thu")).toBe("Coming 2"))
    await waitFor(() => expect(button(/Hà Thu/)).toHaveFocus())
  })

  it("asks when somebody late will be there, and undoes both steps at once", async () => {
    await open()
    await choose("Minh An", "Late")
    const field = await screen.findByLabelText(
      "What time will Minh An be there?"
    )
    expect(field).not.toHaveFocus()
    // Only times, and only those that are still to come: nobody writes a reason for somebody else.
    fireEvent.click(field)
    const times = await screen.findAllByRole("option")
    expect(times.at(1)).toHaveTextContent("19:25")
    expect(times.at(-1)).toHaveTextContent("20:55")
    press(screen.getByRole("option", { name: "19:30" }))
    await waitFor(() => expect(field).toHaveTextContent("19:30"))
    fireEvent.keyDown(field, { key: "Enter" })
    expect(await screen.findByText("Minh An: late, 19:30")).toBeVisible()
    expect(screen.queryByRole("combobox")).toBeNull()
    expect(button(/Minh An/)).toHaveTextContent("Arriving 19:30, added by you")
    expect(button(/Minh An/)).toHaveFocus()

    // One message and one Undo for both.
    await waitFor(() => expect(screen.queryByText("Minh An: late")).toBeNull())
    fireEvent.click(button("Undo"))
    await waitFor(() => expect(groupOf("Minh An")).toBe("Coming 2"))
    await waitFor(() =>
      expect(writes.map(({ body }) => body)).toEqual([
        { reply: "late", note: "" },
        { reply: "late", note: "19:30" },
        { undoId: "undo 1" },
      ])
    )
  })

  it("saves the time on leaving the field, and nothing when it is empty", async () => {
    await open()
    await choose("Hà Thu", "Late")
    fireEvent.blur(
      await screen.findByLabelText("What time will Hà Thu be there?")
    )
    expect(screen.queryByRole("combobox")).toBeNull()
    await choose("Hà Thu", "Late")
    const field = await screen.findByLabelText(
      "What time will Hà Thu be there?"
    )
    typeTime(field, "20:00")
    fireEvent.blur(field)
    await waitFor(() =>
      expect(writes.map(({ body }) => body)).toEqual([
        { reply: "late", note: "" },
        { reply: "late", note: "20:00" },
      ])
    )
  })

  it("saves a chosen time by itself, and an emptied one too", async () => {
    await open()
    await choose("Hà Thu", "Late")
    const field = await screen.findByLabelText(
      "What time will Hà Thu be there?"
    )
    // "1935" is 19:25 on the way: only the time it ends with counts.
    for (const hm of ["1925", "1930", "1935"]) typeTime(field, hm)
    expect(await screen.findByText("Hà Thu: late, 19:35")).toBeVisible()
    expect(field).toBeInTheDocument()
    fireEvent.click(field)
    press(await screen.findByRole("option", { name: "No time yet" }))
    fireEvent.blur(field)
    await waitFor(() =>
      expect(writes.map(({ body }) => body)).toEqual([
        { reply: "late", note: "" },
        { reply: "late", note: "19:35" },
        { reply: "late", note: "" },
      ])
    )
    expect(button(/Hà Thu/)).not.toHaveTextContent("19:35")
  })

  it("puts the name back when it isn't saved, and tries again", async () => {
    await open()
    let fail = () => {}
    down = new Promise((resolve) => (fail = resolve))
    await choose("Hà Thu", "Coming")
    await waitFor(() => expect(groupOf("Hà Thu")).toBe("Coming 3"))
    fail()
    const retry = await screen.findByRole("button", { name: "Try again" })
    await waitFor(() => expect(groupOf("Hà Thu")).toBe("No answer 1"))
    await waitFor(() => expect(screen.queryByText("Hà Thu: coming")).toBeNull())
    down = null
    fireEvent.click(retry)
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(groupOf("Hà Thu")).toBe("Coming 3")
  })

  it("sends nothing for the answer somebody already gave", async () => {
    await open()
    await choose("Nguyễn Ngân", "Late")
    expect(button(/Nguyễn Ngân/)).toHaveTextContent("“Class ends 19:00”")
    await choose("Minh An", "Coming")
    expect(writes).toEqual([])
  })

  it("says what is known about free time, and leads to the person", async () => {
    await open()
    expect(button(/Hà Thu/)).toHaveTextContent("Hasn't marked free time")
    fireEvent.click(button(/Hà Thu/))
    expect(
      await screen.findByRole("menuitem", { name: "Open Hà Thu" })
    ).toHaveAttribute("href", "/app/shows/s1/people?person=thu")
  })

  it("only shows the answers once the rehearsal is over", async () => {
    await open({ isOver: true })
    expect(screen.getByText("Minh An")).toBeVisible()
    expect(screen.queryAllByRole("button")).toEqual([])
  })

  it("offers nobody's answer to the admin of a show that is over, also when the rehearsal is still ahead", async () => {
    await open({ mayWriteDown: false })
    expect(screen.getByText("Minh An")).toBeVisible()
    expect(screen.queryByRole("button", { name: /Minh An/ })).toBeNull()
    expect(
      screen.getByRole("button", { name: "Copy a reminder" })
    ).toBeVisible()
  })
})
