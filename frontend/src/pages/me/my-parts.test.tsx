import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import type { MembershipDto } from "@/contracts/api"
import { MyParts } from "@/pages/me/my-parts"
import { json, stubApi } from "@/test/api"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function open() {
  const membership: MembershipDto = {
    memberId: "me",
    workspaceId: "w",
    workspaceName: "Lossless",
    timezone: "Asia/Ho_Chi_Minh",
    role: "member",
    managesShows: false,
    seesMembers: false,
    canInvite: false,
    capabilities: ["Vocals"],
    parts: ["Vocals", "Bass"],
    partsBy: { memberId: "tam", name: "Tam Lê" },
  }
  const saved: unknown[] = []
  store.dispatch(api.util.resetApiState())
  stubApi(async (request) => {
    if (request.method === "PATCH") {
      const body = (await request.json()) as Partial<MembershipDto>
      saved.push(body)
      Object.assign(membership, body, { partsBy: null })
      return json({ id: "me", ...body })
    }
    return json({
      user: { id: "u", name: "Hà Thu", email: "thu@x.org", avatarUrl: null },
      memberships: [membership],
      invitations: [],
      joinRequests: [],
      canStartClub: false,
    })
  })
  render(
    <Provider store={store}>
      <MyParts />
    </Provider>
  )
  const line = await screen.findByText(
    "Chosen by Tam Lê. Change it if it's wrong."
  )
  return { line, saved, membership }
}

it("says who filled it in, until the person changes it", async () => {
  const { line, saved } = await open()
  expect(screen.getByRole("button", { name: "Vocals" })).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  fireEvent.click(screen.getByRole("button", { name: "Bass" }))
  await vi.waitFor(() => expect(line).not.toBeInTheDocument())
  expect(saved).toEqual([{ capabilities: ["Vocals", "Bass"] }])
})

it("is their own word once they agree", async () => {
  const { line, saved } = await open()
  fireEvent.click(screen.getByRole("button", { name: "That's right" }))
  await vi.waitFor(() => expect(line).not.toBeInTheDocument())
  expect(saved).toEqual([{ capabilities: ["Vocals"] }])
})

it("goes on with the club's new names when it renames the parts while this page is open", async () => {
  const { line, saved, membership } = await open()
  fireEvent.click(screen.getByRole("button", { name: "Bass" }))
  await vi.waitFor(() => expect(line).not.toBeInTheDocument())
  Object.assign(membership, {
    parts: ["Hát chính", "Bass"],
    capabilities: ["Hát chính", "Bass"],
  })
  act(() => void store.dispatch(api.util.invalidateTags(["Me"])))
  const vocal = await screen.findByRole("button", { name: "Hát chính" })
  expect(vocal).toHaveAttribute("aria-pressed", "true")
  fireEvent.click(screen.getByRole("button", { name: "Bass" }))
  await vi.waitFor(() => expect(saved).toHaveLength(2))
  expect(saved.at(-1)).toEqual({ capabilities: ["Hát chính"] })
})
