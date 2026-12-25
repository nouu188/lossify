import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { ListedMemberDto } from "@/contracts/api"
import { DAY } from "@/contracts/logic"
import { anOverview, aShow } from "@/lib/overview.fixture"
import { aMember, openClub } from "@/pages/club/club.fixture"
import { json } from "@/test/api"
import { en } from "@/test/setup-texts"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const PEOPLE = [
  aMember("Me", { role: "admin" }),
  aMember("An", { capabilities: ["Trống"], showIds: ["s1"] }),
  aMember("Bình", { showIds: ["s2"] }),
  aMember("Chi", { capabilities: [], showIds: ["s1", "s2"] }),
  aMember("Dương", { role: "admin", showIds: ["s1"] }),
  aMember("Giang", { showIds: ["s1"] }),
  aMember("Hà", { showIds: ["s1"] }),
  aMember("Khoa", { email: "khoa.le@gmail.com" }),
  aMember("linh", { status: "invited", capabilities: [] }),
]
const aSpace = (id: string, name: string, inDays: number, canManage: boolean) =>
  aShow(inDays, {
    space: {
      id,
      name,
      canManage,
      eventAt: new Date(Date.now() + inDays * DAY).toISOString(),
    },
  }).space

/** The coordinator runs Tình Ca and sings in Đêm Nhạc. */
function open(
  who: "admin" | "coordinator",
  path = "/app/club/people",
  people: ListedMemberDto[] = PEOPLE
) {
  const calls: unknown[] = []
  const { router, requests } = openClub(who, path, {
    "/workspaces/w": () =>
      json({ id: "w", name: "Lossless", parts: [], invite: null }),
    "/workspaces/w/members": () => json(people),
    "/workspaces/w/spaces": () =>
      json([
        aSpace("s1", "Tình Ca", 9, true),
        aSpace("s2", "Đêm Nhạc", 20, who === "admin"),
        aSpace("s0", "Last year", -300, true),
      ]),
    "/spaces/s1/members": async (request) => {
      const { memberIds } = (await request.json()) as { memberIds: string[] }
      calls.push(["add", ...memberIds])
      const added = people.filter(
        (p) => memberIds.includes(p.id) && !p.showIds.includes("s1")
      )
      return json({
        added: added.map((p) => ({ ...p, memberId: p.id })),
      })
    },
    "/take-back": async (request) => {
      const { memberIds } = (await request.json()) as { memberIds: string[] }
      calls.push(["take back", ...memberIds])
      return json({ takenBackIds: memberIds })
    },
  })
  return { router, requests, calls }
}
const rows = () => [...document.querySelectorAll<HTMLElement>("#members li")]
const names = () =>
  rows().flatMap((row) =>
    PEOPLE.filter((p) => within(row).queryByText(p.name)).map((p) => p.name)
  )
const rowOf = async (name: string) =>
  (await screen.findByText(name)).closest("li")

describe("people of the club", () => {
  it("finds somebody by part without accents, and keeps the search in the address", async () => {
    const { router } = open("coordinator")
    const search = await screen.findByRole("searchbox")
    fireEvent.change(search, { target: { value: "trong" } })
    expect(names()).toEqual(["An"])
    expect(screen.getByText("1 of 8 members")).toBeVisible()
    fireEvent.blur(search)
    await waitFor(() =>
      expect(router.state.location.search).toBe("?find=trong")
    )
  })

  it("says in which shows ahead somebody is, and shows the address only when it is what a search found", async () => {
    open("admin")
    expect(await rowOf("Giang")).toHaveTextContent("In Tình Ca")
    expect(await rowOf("Chi")).toHaveTextContent("In Tình Ca and Đêm Nhạc")
    expect(await rowOf("Khoa")).toHaveTextContent("Not in a show")
    expect(screen.queryByText("khoa.le@gmail.com")).toBeNull()
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "le@gmail" },
    })
    expect(names()).toEqual(["Khoa"])
    expect(await rowOf("Khoa")).toHaveTextContent("khoa.le@gmail.com")
  })

  it("opens with the people an overview line is about already picked, without the reader", async () => {
    const { router } = open(
      "admin",
      "/app/club/people?only=no-show&pick=all#members"
    )
    expect(await screen.findByText("1 person chosen")).toBeVisible()
    expect(names()).toEqual(["Khoa"])
    expect(document.activeElement).toHaveAttribute("id", "members")
    fireEvent.click(screen.getByRole("button", { name: "Stop choosing" }))
    expect(screen.getByRole("button", { name: "Choose several" })).toHaveFocus()
    expect(router.state.location.search).toBe("?only=no-show")
    fireEvent.click(screen.getByRole("button", { name: /^Not in a show/ }))
    expect(names()).toHaveLength(PEOPLE.length)
  })

  it("shows who has no song yet, when the charts ask for it", async () => {
    openClub("coordinator", "/app/club/people?only=no-song#members", {
      "/workspaces/w/members": () => json(PEOPLE),
      "/workspaces/w/spaces": () => json([aSpace("s1", "Tình Ca", 9, true)]),
      "/workspaces/w/overview": () =>
        json(
          anOverview([], { noSong: [{ memberId: "giang", name: "Giang" }] })
        ),
    })
    const chip = await screen.findByRole("button", {
      name: "No song yet, 1 person",
    })
    expect(names()).toEqual(["Giang"])
    fireEvent.click(chip)
    expect(names()).toHaveLength(PEOPLE.length)
  })

  it("shows coordinators who is missing in the show they run", async () => {
    const { requests } = open("coordinator")
    fireEvent.click(
      await screen.findByRole("button", { name: "Not in Tình Ca, 2 people" })
    )
    expect(names()).toEqual(["Bình", "Khoa"])
    expect(await rowOf("Bình")).toHaveTextContent("In Đêm Nhạc")
    // They see only some of the shows, so nobody is said to be in none.
    expect(await rowOf("Khoa")).not.toHaveTextContent("Not in a show")
    expect(requests.some(({ url }) => url.endsWith("/overview"))).toBe(false)
  })

  it("has no roles, addresses or invite link for coordinators, but says who has it", async () => {
    open("coordinator")
    expect(
      await screen.findByText(/Me or Dương can send it|Dương can send it/)
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: /^More for/ })).toBeNull()
    expect(screen.queryByText("Add by email")).toBeNull()
  })

  it("adds one person with one tap on the show, and takes them out again", async () => {
    const { calls } = open("coordinator")
    fireEvent.click(
      await screen.findByRole("button", { name: "Add to a show: Bình" })
    )
    const dialog = await screen.findByRole("dialog")
    fireEvent.click(within(dialog).getByRole("button", { name: /Tình Ca/ }))
    expect(await screen.findByText("Added Bình to Tình Ca")).toBeVisible()
    expect(calls).toEqual([["add", "bình"]])
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }))
    await waitFor(() => expect(calls[1]).toEqual(["take back", "bình"]))
  })

  it("does not offer a show to somebody who is in every one the reader runs", async () => {
    open("coordinator")
    const row = await rowOf("An")
    expect(within(row!).queryByRole("button")).toBeNull()
  })

  it("adds several at once", async () => {
    const { calls } = open("coordinator")
    fireEvent.click(
      await screen.findByRole("button", { name: "Choose several" })
    )
    expect(screen.getByRole("button", { name: "Add to a show" })).toBeDisabled()
    fireEvent.click(screen.getByRole("checkbox", { name: "An" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Bình" }))
    expect(screen.getByText("2 people chosen")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Add to a show" }))
    fireEvent.click(await screen.findByRole("button", { name: /1 of them/ }))
    expect(await screen.findByText("Added Bình to Tình Ca")).toBeVisible()
    expect(calls).toEqual([["add", "an", "bình"]])
    expect(screen.queryByRole("checkbox")).toBeNull()
  })

  it("finds everybody somebody invited, and takes those invitations back together", async () => {
    const invited = (name: string, invitedByName: string) =>
      aMember(name, {
        status: "invited",
        invitedByName,
        invitedById: invitedByName.toLowerCase(),
      })
    const { calls } = open("admin", "/app/club/people?only=invited", [
      ...PEOPLE,
      invited("x1", "Giang"),
      invited("x2", "Giang"),
      invited("x3", "Me"),
    ])
    expect(await rowOf("x1")).toHaveTextContent("Invited by Giang")
    expect(await rowOf("x3")).not.toHaveTextContent("Invited by")
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "giang" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Choose several" }))
    fireEvent.click(screen.getByRole("button", { name: "Choose all 2" }))
    fireEvent.click(
      screen.getByRole("button", { name: "Withdraw 2 invitations" })
    )
    const question = await screen.findByRole("dialog", {
      name: "Withdraw 2 invitations?",
    })
    fireEvent.click(
      within(question).getByRole("button", { name: "Withdraw 2 invitations" })
    )
    expect(await screen.findByText("Withdrew 2 invitations")).toBeVisible()
    expect(calls).toEqual([["take back", "x1", "x2"]])
  })

  it("does not let coordinators take invitations back", async () => {
    open("coordinator", "/app/club/people?only=invited")
    fireEvent.click(
      await screen.findByRole("button", { name: "Choose several" })
    )
    fireEvent.click(screen.getByRole("button", { name: "Choose 1 person" }))
    expect(screen.queryByRole("button", { name: /^Withdraw/ })).toBeNull()
  })

  it("does not take somebody of the same name for the reader", async () => {
    open("admin", undefined, [
      aMember("Me", { role: "admin" }),
      aMember("Me", { id: "other-me" }),
      aMember("mine", {
        status: "invited",
        invitedByName: "Me",
        invitedById: "me",
      }),
      aMember("theirs", {
        status: "invited",
        invitedByName: "Me",
        invitedById: "other-me",
      }),
    ])
    expect(await rowOf("theirs")).toHaveTextContent("Invited by Me")
    expect(await rowOf("mine")).not.toHaveTextContent("Invited by")
  })

  it("offers with a removal to withdraw what that person has invited", async () => {
    open("admin", undefined, [
      ...PEOPLE,
      aMember("x1", { status: "invited", invitedById: "an" }),
      aMember("x2", { status: "invited", invitedById: "giang" }),
      // Joined long ago.
      aMember("x3", { invitedById: "an" }),
    ])
    fireEvent.click(await screen.findByRole("button", { name: "More for An" }))
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Remove from the club" })
    )
    expect(
      await screen.findByRole("checkbox", {
        name: "Also withdraw the open invitation from An",
      })
    ).toBeVisible()
  })

  it("offers no show to add to when the reader runs none ahead", async () => {
    openClub("coordinator", "/app/club/people?pick=all", {
      "/workspaces/w/members": () => json(PEOPLE),
      "/workspaces/w/spaces": () =>
        json([
          aSpace("s0", "Last week", -7, true),
          aSpace("s2", "Đêm Nhạc", 20, false),
        ]),
    })
    await rowOf("Khoa")
    expect(screen.queryByRole("button", { name: /^Add to a show/ })).toBeNull()
    expect(screen.queryByRole("button", { name: "Choose several" })).toBeNull()
    expect(screen.queryByRole("checkbox")).toBeNull()
  })

  it("tells whoever ran a show that is over who can see the members now", async () => {
    const { requests } = openClub("past", "/app/club/people", {})
    expect(
      await screen.findByText(en.core.problems["club/only-admins-see-members"])
    ).toBeVisible()
    expect(screen.queryByRole("link", { name: "People" })).toBeNull()
    expect(requests.some((r) => r.url.endsWith("/members"))).toBe(false)
  })

  it("starts a small club with the invite link and a grown one with its people", async () => {
    const first = async () => {
      await screen.findByText("Invite people")
      return screen.getAllByRole("heading", { level: 2 })[0].textContent
    }
    open("admin")
    expect(await first()).toBe("8 members, 1 invited")
    cleanup()
    open("admin", undefined, PEOPLE.slice(0, 2))
    expect(await first()).toBe("Invite people")
    // Two people need no filter.
    expect(screen.queryByRole("button", { name: /^Not in a show/ })).toBeNull()
  })

  it("shows its placeholder long enough to be seen, and lands on the part a link names afterwards", async () => {
    openClub("admin", "/app/club/people#members", {
      "/workspaces/w": () =>
        json({ id: "w", name: "Lossless", parts: [], invite: null }),
      "/workspaces/w/members": async () => {
        await new Promise((done) => setTimeout(done, 480))
        return json(PEOPLE)
      },
    })
    const place = () => document.querySelector('[data-slot="skeleton"]')
    await waitFor(() => expect(place()).not.toBeNull())
    const since = performance.now()
    await rowOf("Khoa")
    expect(place()).toBeNull()
    expect(performance.now() - since).toBeGreaterThan(250)
    expect(document.getElementById("members")).toHaveFocus()
  })
})
