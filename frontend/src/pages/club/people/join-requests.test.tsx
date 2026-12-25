import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type {
  AnswerRequestsInput,
  AskLinkDto,
  JoinRequestDto,
  ListedMemberDto,
} from "@/contracts/api"
import { authApi } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import { aShow } from "@/lib/overview.fixture"
import { aMember, openClub } from "@/pages/club/club.fixture"
import { json } from "@/test/api"

const aRequest = (
  name: string,
  more: Partial<JoinRequestDto> = {}
): JoinRequestDto => ({
  id: name.toLowerCase(),
  name,
  email: `${name.toLowerCase()}@x.org`,
  avatarUrl: null,
  capabilities: ["Vocals"],
  note: null,
  createdAt: "2026-12-24T00:00:00.000Z",
  mark: null,
  ...more,
})
const many = (n: number) =>
  Array.from({ length: n }, (_, i) => aRequest(`P${i + 1}`))

const LINK = "http://localhost:3000/join/ask"
let copied: string[] = []

/** The page with a small server behind it. */
function open({
  who = "admin" as Parameters<typeof openClub>[0],
  waiting = [aRequest("An"), aRequest("Mai"), aRequest("Tú")],
  ask = { code: "ask", open: true } as AskLinkDto | null,
  path = "/app/club/people",
} = {}) {
  const server = {
    waiting,
    declined: [] as JoinRequestDto[],
    members: [aMember("Me", { role: "admin" })] as ListedMemberDto[],
    ask,
    refusal: null as Response | null,
    /** Lets an answer through. */
    held: null as Promise<void> | null,
  }
  const calls: string[] = []
  const { requests } = openClub(who, path, {
    "/workspaces/w": () =>
      json({
        id: "w",
        name: "Lossless",
        parts: [],
        invite: null,
        ask: server.ask,
      }),
    "/workspaces/w/members": () => json(server.members),
    "/workspaces/w/spaces": () => json([aShow(9).space]),
    "/workspaces/w/join-requests": () => json(server.waiting),
    "/workspaces/w/ask-link": (request) => {
      calls.push(`${request.method} ask-link`)
      if (request.method === "DELETE") {
        server.ask = { code: server.ask!.code, open: false }
        return new Response(null, { status: 204 })
      }
      server.ask = { code: "ask", open: true }
      return json(server.ask)
    },
    "/ask-link/renew": () => {
      calls.push("renew")
      server.ask = { code: "new", open: true }
      return json(server.ask)
    },
    "/join-requests/answer": async (request) => {
      const { ids, answer } = (await request.json()) as AnswerRequestsInput
      calls.push(`${answer} ${ids.join(" ")}`)
      await server.held
      if (server.refusal) return server.refusal.clone()
      const from = answer === "wait" ? server.declined : server.waiting
      const found = from.filter(({ id }) => ids.includes(id))
      const left = from.filter(({ id }) => !ids.includes(id))
      if (answer === "wait") {
        server.declined = left
        server.waiting = [...found, ...server.waiting]
      } else server.waiting = left
      if (answer === "decline") server.declined = found
      if (answer === "accept")
        server.members = [
          ...server.members,
          ...found.map(({ name, id }) => aMember(name, { id: `m-${id}` })),
        ]
      return json({
        ids: found.map(({ id }) => id),
        memberIds: answer === "accept" ? found.map(({ id }) => `m-${id}`) : [],
      })
    },
  })
  return { server, calls, requests }
}

const section = () => document.querySelector<HTMLElement>("#requests")!
const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole("button", { name }))
const choose = async (menu: string, item: string) => {
  fireEvent.click(await screen.findByRole("button", { name: menu }))
  fireEvent.click(await screen.findByRole("menuitem", { name: item }))
}

beforeEach(() => {
  copied = []
  vi.stubGlobal("navigator", {
    ...navigator,
    userAgent: navigator.userAgent,
    language: "en",
    clipboard: {
      writeText: (text: string) => {
        copied.push(text)
        return Promise.resolve()
      },
    },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
})

describe("requests to join", () => {
  it("accepts one, goes on with the next, and says what to do now", async () => {
    const { calls } = open()
    const button = await screen.findByRole("button", { name: "Accept An" })
    button.focus()
    fireEvent.click(button)

    expect(await screen.findByText("2 requests to join")).toBeVisible()
    expect(calls).toEqual(["accept an"])
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Accept Mai" })).toHaveFocus()
    )
    expect(
      within(section()).getByRole("heading", { name: "An accepted" })
    ).toBeVisible()
    // Said where every other change is said, too: with a long list that box is far down.
    const toast = await screen.findByRole("dialog", { name: "An accepted" })
    expect(toast).toHaveTextContent(
      "Lossify doesn't tell them. There's a message for them below the list."
    )
    // They are in the list of members in the same moment.
    expect(await screen.findByText("2 members")).toBeVisible()

    await press("Copy the answer message")
    await waitFor(() => expect(copied).toHaveLength(1))
    expect(copied[0]).toContain(LINK)
    expect(copied[0]).not.toContain("An")
  })

  it("asks once before it accepts everybody, except those to look at twice", async () => {
    const { calls } = open({
      waiting: [
        ...many(13),
        aRequest("Linh", { mark: "same-name" }),
        aRequest("Huy", { mark: "removed" }),
      ],
    })
    expect(await screen.findByText("15 requests to join")).toBeVisible()
    expect(within(section()).getAllByRole("listitem")).toHaveLength(12)

    await press("Accept all 13")
    const dialog = await screen.findByRole("dialog", { name: "Accept all 13?" })
    expect(dialog).toHaveTextContent(
      "They're in the club right away. 1 of them isn't shown yet. This leaves out 2 people who have the same name as someone else or were removed before. Accept them separately."
    )
    expect(
      within(dialog).getByRole("button", { name: "Not now" })
    ).toBeVisible()
    expect(calls).toEqual([])
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Accept all 13" })
    )
    expect(await screen.findByText("2 requests to join")).toBeVisible()
    expect(calls[0].split(" ")).toHaveLength(14)
    expect(calls[0]).not.toMatch(/linh|huy/)
    // What to look at, and the address to tell them apart by.
    expect(screen.getByText("Same name as someone else")).toBeVisible()
    expect(screen.getByText("Was removed from the club before")).toBeVisible()
    expect(screen.getByText("linh@x.org")).toBeVisible()
  })

  it("declines without a question and takes it back", async () => {
    const { calls } = open()
    await choose("More for Mai", "Decline")
    expect(await screen.findByText("Mai declined")).toBeVisible()
    expect(await screen.findByText("2 requests to join")).toBeVisible()
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(await screen.findByText("3 requests to join")).toBeVisible()
    expect(calls).toEqual(["decline mai", "wait mai"])
    expect(within(section()).queryByText(/accepted/)).toBeNull()
  })

  it("asks before it declines everybody, because they are kept out for two weeks", async () => {
    const { calls } = open({ waiting: many(14) })
    await choose("More for these requests", "Decline all 14")
    const dialog = await screen.findByRole("dialog", {
      name: "Decline all 14?",
    })
    expect(dialog).toHaveTextContent(
      "They can ask again after about 14 days. 2 of them aren't shown yet."
    )
    const inside = within(dialog)
    fireEvent.click(inside.getByRole("button", { name: "Keep requests" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(calls).toEqual([])

    await choose("More for these requests", "Decline all 14")
    await press("Decline all 14")
    expect(await screen.findByText("14 people declined")).toBeVisible()
    await waitFor(() => expect(section()).toBeNull())
    // The keyboard goes on with the members.
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "1 member" })).toHaveFocus()
    )
    await press("Undo")
    expect(await screen.findByText("14 requests to join")).toBeVisible()
  })

  it("goes at once when the reader is no club admin any more, though they may still invite", async () => {
    open()
    await screen.findByText("3 requests to join")
    const club = store.getState()
    const { data: me } = authApi.endpoints.getMe.select()(club)
    act(() => {
      store.dispatch(
        authApi.util.upsertQueryData("getMe", undefined, {
          ...me!,
          memberships: me!.memberships.map((m) => ({
            ...m,
            role: "member" as const,
            managesShows: true,
            seesMembers: true,
            canInvite: true,
          })),
        })
      )
    })
    await waitFor(() => expect(section()).toBeNull())
    expect(screen.getByRole("heading", { name: "1 member" })).toBeVisible()
    expect(screen.queryByText("Tú")).toBeNull()
  })

  it("answers once, however often the button is pressed", async () => {
    const { server, calls } = open()
    let go = () => {}
    server.held = new Promise((resolve) => (go = resolve))
    const button = await screen.findByRole("button", { name: "Accept An" })
    fireEvent.click(button)
    fireEvent.click(button)
    await waitFor(() => expect(calls).toHaveLength(1))
    fireEvent.click(screen.getByRole("button", { name: "Accept An" }))
    await act(async () => go())
    await screen.findByText("2 requests to join")
    // The next row has moved under the finger of somebody who taps twice.
    fireEvent.click(screen.getByRole("button", { name: "Accept Mai" }), {
      detail: 2,
    })
    expect(calls).toEqual(["accept an"])
  })

  it("says it when somebody else was faster, and thanks nobody for it", async () => {
    const { server } = open()
    await screen.findByRole("button", { name: "Accept An" })
    server.waiting = server.waiting.slice(1)
    await press("Accept An")
    expect(
      await screen.findByText(
        "1 person has withdrawn or was answered by someone else."
      )
    ).toBeVisible()
    expect(await screen.findByText("2 requests to join")).toBeVisible()
    expect(within(section()).queryByText(/accepted$/)).toBeNull()
  })

  it("keeps everybody when the club has no room for all", async () => {
    const { server } = open()
    server.refusal = json(
      {
        status: 409,
        code: "forbidden",
        reason: "club/max-people",
        values: { max: 300 },
      },
      409
    )
    await press("Accept all 3")
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Accept all 3",
      })
    )
    expect(await screen.findByRole("alert")).toHaveTextContent(/300/)
    expect(within(section()).getAllByRole("listitem")).toHaveLength(3)
  })

  it("takes the keyboard to what was done when nobody waits any more", async () => {
    open({ waiting: [aRequest("An")] })
    // With one person there is no button for all.
    const button = await screen.findByRole("button", { name: "Accept An" })
    expect(screen.queryByRole("button", { name: /^Accept all/ })).toBeNull()
    button.focus()
    fireEvent.click(button)
    await waitFor(() =>
      expect(
        within(section()).getByRole("heading", { name: "An accepted" })
      ).toHaveFocus()
    )
    // No list is left that the message could stand below.
    expect(screen.queryByText(/below the list/)).toBeNull()
  })

  it("is where the link on Home leads", async () => {
    open({ path: "/app/club/people#requests" })
    await screen.findByText("3 requests to join")
    await waitFor(() => expect(section()).toHaveFocus())
  })

  it.each(["coordinator", "member"] as const)(
    "is nothing for a %s, and nothing is asked for",
    async (who) => {
      const { requests } = open({ who })
      if (who === "coordinator")
        await screen.findByRole("heading", { name: "1 member" })
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
      expect(section()).toBeNull()
      expect(screen.queryByRole("button", { name: "Write a post" })).toBeNull()
      expect(requests.some(({ url }) => url.includes("join-requests"))).toBe(
        false
      )
    }
  )
})

describe("the post", () => {
  const field = () => screen.findByRole("textbox", { name: "Post" })

  it("has the link in every copy, whatever was made of the text", async () => {
    const { calls } = open()
    await press("Write a post")
    expect((await field()).textContent).toContain("Lossless")
    await press("Copy post")
    fireEvent.change(await field(), { target: { value: "Come and sing" } })
    await press("Copy post")
    fireEvent.change(await field(), { target: { value: "" } })
    await press("Copy post")

    await waitFor(() => expect(copied).toHaveLength(3))
    expect(copied[0]).toMatch(/Lossless[\s\S]+\n.*join\/ask$/)
    expect(copied[1]).toMatch(/^Come and sing\n.*join\/ask$/)
    expect(copied[2]).toMatch(/^[^\n]*join\/ask$/)
    expect(calls).toEqual([])
  })

  it("turns the link on with the first copy, not when somebody has a look", async () => {
    const { calls } = open({ ask: null })
    await press("Write a post")
    await screen.findByText(
      "Copying the post turns on the link for asking to join and adds it as the last line."
    )
    expect(calls).toEqual([])
    await press("Copy post")
    expect(await screen.findByText("Post copied")).toBeVisible()
    expect(calls).toEqual(["POST ask-link"])
    expect(copied[0]).toContain(LINK)
    expect(
      await screen.findByRole("button", {
        name: "Change or turn off the link for asking to join",
      })
    ).toBeVisible()
  })

  it("also has the message for those who asked, for whoever posts it later", async () => {
    open()
    await press("Write a post")
    await choose(
      "Change or turn off the link for asking to join",
      "Copy the answer message"
    )
    await waitFor(() => expect(copied).toHaveLength(1))
    expect(copied[0]).toMatch(/asked to join Lossless.+join\/ask$/)
  })

  it("keeps the text until it is wanted again", async () => {
    open()
    await press("Write a post")
    fireEvent.change(await field(), { target: { value: "Come and sing" } })
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0])
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await press("Write a post")
    expect(await field()).toHaveValue("Come and sing")
  })

  it("replaces the link and turns it off, each after a question", async () => {
    const { calls } = open()
    await press("Write a post")
    const menu = "Change or turn off the link for asking to join"
    await choose(menu, "Replace the link for asking to join")
    await press("Replace the link for asking to join")
    expect(
      await screen.findByText("Link for asking to join replaced")
    ).toBeVisible()
    expect(await screen.findByText(/join\/new$/)).toBeVisible()

    await choose(menu, "Turn off the link for asking to join")
    await press("Turn off the link for asking to join")
    await screen.findByText(/^Copying the post turns on the link/)
    expect(calls).toEqual(["renew", "DELETE ask-link"])
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Copy post" })).toHaveFocus()
    )
  })
})
