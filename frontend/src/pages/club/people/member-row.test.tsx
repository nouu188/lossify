import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { MemberDto } from "@/contracts/api"
import { FillFreeTimeContext } from "@/pages/availability/use-fill-free-time"
import { MemberRow } from "@/pages/club/people/member-row"
import { json, stubApi } from "@/test/api"
import { en } from "@/test/setup-texts"

const active: MemberDto = {
  id: "m1",
  name: "Minh An",
  email: null,
  avatarUrl: null,
  role: "member",
  capabilities: [],
  status: "active",
  invitedById: null,
  invitedByName: null,
  joinedAt: "2026-12-01T00:00:00.000Z",
}
const invited: MemberDto = {
  ...active,
  name: "linh",
  email: "linh@gmail.com",
  status: "invited",
  joinedAt: null,
}

const rowOf = (
  member: MemberDto,
  linkWorks = true,
  invitations: string[] = []
) => (
  <Provider store={store}>
    <ul>
      <MemberRow
        wid="w"
        member={member}
        isMe={false}
        canManage
        linkWorks={linkWorks}
        note={null}
        invitations={invitations}
        onAddToShow={() => undefined}
      />
    </ul>
    <Toaster />
  </Provider>
)
const show = (...row: Parameters<typeof rowOf>) => render(rowOf(...row))
const ask = async (name: string, action: string, question: string) => {
  fireEvent.click(screen.getByRole("button", { name: `More for ${name}` }))
  fireEvent.click(await screen.findByRole("menuitem", { name: action }))
  await screen.findByText(question)
}
const askToRemove = () =>
  ask("Minh An", "Remove from the club", "Remove Minh An from the club?")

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
  vi.unstubAllGlobals()
})

describe("MemberRow", () => {
  it("keeps the address in the menu, where it can be copied", async () => {
    const writeText = vi.fn(() => Promise.resolve())
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    show({ ...active, email: "an@gmail.com" })
    expect(screen.getByRole("listitem")).toHaveTextContent(
      /^MAMinh AnNo parts chosen yetAdd to a show$/
    )
    fireEvent.click(screen.getByRole("button", { name: "More for Minh An" }))
    fireEvent.click(await screen.findByRole("menuitem", { name: "Copy email" }))
    expect(await screen.findByText("Copied")).toBeVisible()
    expect(writeText).toHaveBeenCalledWith("an@gmail.com")
  })

  it.each([
    [active, "Minh An"],
    // Not joined yet: they are known by their address.
    [invited, "linh@gmail.com"],
  ])("offers to mark free time for them", async (member, name) => {
    const fill = vi.fn()
    render(
      <FillFreeTimeContext value={fill}>{rowOf(member)}</FillFreeTimeContext>
    )
    fireEvent.click(screen.getByRole("button", { name: `More for ${name}` }))
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Mark free time for them" })
    )
    expect(fill).toHaveBeenCalledWith(
      expect.objectContaining({ people: [{ memberId: "m1", name }] })
    )
  })

  it("says before and after a removal that the invite link is off", async () => {
    show(active)
    await askToRemove()
    expect(
      screen.getByText(/The invite link will be turned off/)
    ).toBeInTheDocument()
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Minh An" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: "Remove from the club" })
    )
    expect(
      await screen.findByText(
        "The invite link is now off. You can create a new one on this page."
      )
    ).toBeInTheDocument()
  })

  it("withdraws the invitations of whoever is removed, when the admin says so", async () => {
    const requests = stubApi((request) =>
      request.method === "DELETE"
        ? new Response(null, { status: 204 })
        : json({ takenBackIds: ["x1", "x2"] })
    )
    show(active, true, ["x1", "x2"])
    await askToRemove()
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Also withdraw the 2 open invitations from Minh An",
      })
    )
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Minh An" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: "Remove from the club" })
    )
    // One message: two would hide each other.
    expect(
      await screen.findByText(
        "Withdrew 2 invitations. The invite link is now off. You can create a new one on this page."
      )
    ).toBeVisible()
    expect(screen.getByText("Removed Minh An from the club")).toBeVisible()
    expect(screen.queryByText("Withdrew 2 invitations")).toBeNull()
    // First the person, who could invite again until then.
    expect(requests.map((r) => r.method)).toEqual(["DELETE", "POST"])
    expect(await requests[1].json()).toEqual({ memberIds: ["x1", "x2"] })
  })

  it("says that the person is gone also when their invitations are not, and tries those again", async () => {
    let works = false
    stubApi((request) =>
      request.method === "DELETE"
        ? new Response(null, { status: 204 })
        : json({ takenBackIds: ["x1"] }, works ? 200 : 503)
    )
    show(active, false, ["x1"])
    await askToRemove()
    expect(
      screen.getByText("Otherwise this person can still join as a member.")
    ).toBeVisible()
    fireEvent.click(screen.getByRole("checkbox"))
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Minh An" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: "Remove from the club" })
    )
    expect(
      await screen.findByText("Removed Minh An from the club")
    ).toBeInTheDocument()
    works = true
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }))
    expect(await screen.findByText("Withdrew 1 invitation")).toBeVisible()
  })

  it("forgets the tick when the question is closed", async () => {
    show(active, true, ["x1"])
    await askToRemove()
    fireEvent.click(screen.getByRole("checkbox"))
    expect(screen.getByRole("checkbox")).toBeChecked()
    fireEvent.click(screen.getByRole("button", { name: "Keep in the club" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await askToRemove()
    expect(screen.getByRole("checkbox")).not.toBeChecked()
  })

  it("leaves the invitations alone unless asked, and offers nothing without any", async () => {
    const requests = stubApi(() => new Response(null, { status: 204 }))
    show(active, true, ["x1"])
    await askToRemove()
    expect(
      screen.getByRole("checkbox", {
        name: "Also withdraw the open invitation from Minh An",
      })
    ).not.toBeChecked()
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Minh An" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: "Remove from the club" })
    )
    await screen.findByText("Removed Minh An from the club")
    expect(requests.map((r) => r.method)).toEqual(["DELETE"])
    cleanup()
    show(active)
    await askToRemove()
    expect(screen.queryByRole("checkbox")).toBeNull()
  })

  it("says a refusal where it stays, since the row may go", async () => {
    stubApi(() =>
      json({ status: 403, code: "x", title: "x", reason: "forbidden" }, 403)
    )
    show(active)
    fireEvent.click(screen.getByRole("button", { name: "More for Minh An" }))
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Make club admin" })
    )
    const said = await screen.findByText(en.core.problems.forbidden)
    expect(within(screen.getByRole("listitem")).queryByRole("alert")).toBeNull()
    expect(said).toBeVisible()
  })

  it("does not mention a link that lets nobody in anyway", async () => {
    show(active, false)
    await askToRemove()
    expect(screen.queryByText(/invite link/)).not.toBeInTheDocument()
  })

  it("does not mention the link for somebody who has not joined", async () => {
    show(invited)
    await ask(
      "linh@gmail.com",
      "Withdraw invitation",
      "Withdraw the invitation to linh@gmail.com?"
    )
    expect(screen.queryByText(/invite link/)).not.toBeInTheDocument()
  })
})
