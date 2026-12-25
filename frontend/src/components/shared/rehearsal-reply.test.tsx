import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { authApi } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import { RehearsalReply } from "@/components/shared/rehearsal-reply"
import { Toaster } from "@/components/ui/toast"
import type { MeDto, RehearsalDto } from "@/contracts/api"
import { FORMER_MEMBER } from "@/contracts/constants"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"
import { en } from "@/test/setup-texts"

type Replies = RehearsalDto["replies"]

const none: Replies = []
const said = (reply: Replies[number]["reply"], note = ""): Replies => [
  { memberId: "me", reply, note, setBy: null },
]
const ui = (replies: Replies, more: Partial<RehearsalDto> = {}) => (
  <Provider store={store}>
    <RehearsalReply
      rehearsal={{
        id: "r1",
        spaceId: "s1",
        startsAt: "2027-01-05T12:00:00.000Z",
        endsAt: "2027-01-05T14:00:00.000Z",
        location: "Room 3",
        previous: null,
        changedAt: null,
        again: null,
        canSuggestTime: false,
        replies,
        ...more,
      }}
    />
    <Toaster />
  </Provider>
)
const button = (name: string) => screen.getByRole("button", { name })
const click = (name: string) => fireEvent.click(button(name))
const pressed = () =>
  screen.queryAllByRole("button", { pressed: true }).map((b) => b.textContent)
const field = () => screen.getByRole("textbox", { name: "Your note" })

let requests: Request[]
const bodies = () =>
  Promise.all(
    requests.map((r) => r.clone().json() as Promise<Record<string, unknown>>)
  )
const sent = async () =>
  (await bodies()).map(({ reply, note }) => ({ reply, note }))

/** What the server says to an answer. */
const answered = async (request: Request) => {
  const { reply, note } = (await request.clone().json()) as {
    reply: string
    note: string
  }
  const replies = [{ memberId: "me", reply, note, setBy: null }]
  return json({ replies, canSuggestTime: false })
}

beforeEach(async () => {
  requests = stubApi(answered)
  const me = {
    user: { id: "u" },
    memberships: [{ workspaceId: "w", memberId: "me" }],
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
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
})

describe("RehearsalReply", () => {
  it("asks, and shows no answer as chosen, until somebody answers", () => {
    render(ui(none))
    expect(
      screen.getByRole("group", { name: "Will you be there?" })
    ).toBeVisible()
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Coming",
      "Late",
      "Can't come",
    ])
    expect(pressed()).toEqual([])
  })

  it("marks the current answer while changing, and tapping it keeps it with its note", () => {
    render(ui(said("late", "19:30")))
    click("Change")
    expect(pressed()).toEqual(["Late"])
    click("Late")
    expect(screen.getByText("“19:30”")).toBeVisible()
    expect(requests).toEqual([])
  })

  it("sends a note with the new answer before the page has caught up", async () => {
    render(ui(said("yes")))
    click("Change")
    click("Can't come")
    expect(await screen.findByText("You can't come")).toBeVisible()
    fireEvent.change(field(), { target: { value: "ốm rồi" } })
    click("Send")
    expect(await screen.findByText("“ốm rồi”")).toBeVisible()
    await waitFor(() => expect(button("Change")).toHaveFocus())
    expect(await sent()).toEqual([
      { reply: "no", note: "" },
      { reply: "no", note: "ốm rồi" },
    ])
  })

  it("believes the server again as soon as its list changes", async () => {
    const { rerender } = render(ui(none))
    click("Coming")
    expect(await screen.findByText("You're coming")).toBeVisible()
    // Moving the rehearsal clears the answers.
    rerender(ui([]))
    expect(screen.getByText("Will you be there?")).toBeVisible()
  })

  it("keeps a note that was typed but not sent", async () => {
    const page = render(ui(said("late")))
    click("Add a note")
    fireEvent.change(field(), { target: { value: "19:30" } })
    page.unmount()
    render(ui(said("late")))
    expect(field()).toHaveValue("19:30")
    expect(field()).not.toHaveFocus()
    click("Send")
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull())
    expect(await sent()).toEqual([{ reply: "late", note: "19:30" }])
  })

  it("says who wrote an answer down, until the person gives their own", async () => {
    const setBy = { memberId: "tam", name: "Tam Lê" }
    render(ui([{ memberId: "me", reply: "late", note: "19:30", setBy }]))
    expect(screen.getByText("Tam Lê added your answer: Late")).toBeVisible()
    expect(screen.getByText("“19:30”")).toBeVisible()
    click("Change")
    expect(pressed()).toEqual(["Late"])
    // The same answer, but now in their own name.
    click("Late")
    expect(await screen.findByText("You'll be late")).toBeVisible()
    expect(await sent()).toEqual([{ reply: "late", note: "19:30" }])
  })

  it("names a writer who has left the club in the words of the reader", () => {
    const setBy = { memberId: null, name: FORMER_MEMBER }
    render(ui([{ memberId: "me", reply: "no", note: "", setBy }]))
    expect(
      screen.getByText("A former member added your answer: Can't come")
    ).toBeVisible()
    inVietnamese()
    expect(
      screen.getByText("Một thành viên cũ ghi giúp bạn: Không đến được")
    ).toBeVisible()
  })

  it("says which rehearsal it answers, and that it has moved since", async () => {
    vi.unstubAllGlobals()
    requests = stubApi(() =>
      json(
        {
          status: 409,
          code: "conflict/stale-version",
          title: "Conflict",
          reason: "rehearsal/moved",
        },
        409
      )
    )
    render(ui(none))
    click("Coming")
    expect(
      await screen.findByText(en.core.problems["rehearsal/moved"])
    ).toBeVisible()
    expect(pressed()).toEqual([])
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
    expect(await bodies()).toEqual([
      {
        reply: "yes",
        note: "",
        startsAt: "2027-01-05T12:00:00.000Z",
        endsAt: "2027-01-05T14:00:00.000Z",
        location: "Room 3",
      },
    ])
  })

  it("keeps a note that the server refused because the rehearsal moved, and the keyboard's place", async () => {
    vi.unstubAllGlobals()
    let moved = true
    requests = stubApi((request) =>
      moved
        ? json(
            {
              status: 409,
              code: "conflict/stale-version",
              title: "Conflict",
              reason: "rehearsal/moved",
            },
            409
          )
        : answered(request)
    )
    const page = render(ui(said("late")))
    click("Add a note")
    fireEvent.change(field(), { target: { value: "kẹt xe tới 19:30" } })
    click("Send")
    await screen.findByText(en.core.problems["rehearsal/moved"])
    // Its answers went when it moved.
    page.rerender(ui(none))
    expect(
      screen.getByRole("group", { name: "Will you be there?" })
    ).toHaveFocus()
    moved = false
    click("Late")
    await waitFor(() => expect(field()).toHaveValue("kẹt xe tới 19:30"))
    click("Send")
    expect(await screen.findByText("“kẹt xe tới 19:30”")).toBeVisible()
    expect((await sent()).slice(1)).toEqual([
      { reply: "late", note: "" },
      { reply: "late", note: "kẹt xe tới 19:30" },
    ])
  })

  it("leaves the focus where it is when a rehearsal moves that nobody is answering", () => {
    const page = render(
      <>
        <button>Elsewhere</button>
        {ui(said("late"))}
      </>
    )
    click("Add a note")
    button("Elsewhere").focus()
    page.rerender(
      <>
        <button>Elsewhere</button>
        {ui(none)}
      </>
    )
    expect(button("Elsewhere")).toHaveFocus()
  })

  it("says who can read a note, before it is written", () => {
    render(ui(said("no")))
    click("Add a note")
    expect(field()).toHaveAccessibleDescription(
      "Show admins and club admins can read your note."
    )
  })

  it("keeps the saved answer when a change fails, and offers to try again", async () => {
    vi.unstubAllGlobals()
    let works = false
    requests = stubApi((request) => (works ? answered(request) : json({}, 503)))
    render(ui(said("late", "19:30")))
    click("Change")
    click("Coming")
    const retry = await screen.findByRole("button", { name: "Try again" })
    expect(pressed()).toEqual(["Late"])
    works = true
    fireEvent.click(retry)
    expect(await screen.findByText("You're coming")).toBeVisible()
  })
  it("offers another time to whoever is late or can't come, where the server allows it", () => {
    const { rerender } = render(ui(said("no"), { canSuggestTime: true }))
    expect(button("Suggest another time")).toBeVisible()
    rerender(ui(said("yes"), { canSuggestTime: true }))
    expect(
      screen.queryByRole("button", { name: "Suggest another time" })
    ).toBeNull()
    rerender(ui(said("no")))
    expect(
      screen.queryByRole("button", { name: "Suggest another time" })
    ).toBeNull()
  })

  it("asks how late, once, when a time was set that they come late to", () => {
    const justSet = { changedAt: new Date().toISOString() }
    const page = render(ui(said("late"), justSet))
    expect(field()).toBeVisible()
    expect(document.body).toHaveFocus()
    click("Done")
    expect(screen.queryByRole("textbox")).toBeNull()
    page.unmount()
    render(ui(said("late"), justSet))
    expect(screen.queryByRole("textbox")).toBeNull()
  })

  it("asks nobody how late who said it long ago", () => {
    render(ui(said("late")))
    expect(screen.queryByRole("textbox")).toBeNull()
  })
})
