import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { InviteDto } from "@/contracts/api"
import { CopyInviteButton } from "@/pages/club/copy-invite-button"
import { json, stubApi } from "@/test/api"

const link = (code: string, expired = false): InviteDto => ({
  code,
  expiresAt: "2027-01-06T05:00:00.000Z",
  expired,
})

function open(invite: InviteDto | null, refuse = false) {
  const copied: string[] = []
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    "ClipboardItem",
    class {
      items: Record<string, Promise<Blob>>
      constructor(items: Record<string, Promise<Blob>>) {
        this.items = items
      }
    }
  )
  vi.stubGlobal("navigator", {
    clipboard: {
      write: async ([item]: [{ items: Record<string, Promise<Blob>> }]) => {
        copied.push(await (await item.items["text/plain"]).text())
      },
    },
  })
  store.dispatch(api.util.resetApiState())
  const requests = stubApi((request) => {
    if (request.method === "GET")
      return json({ id: "w", name: "Lossless", parts: [], invite })
    return refuse
      ? json(
          { status: 403, code: "forbidden", detail: "Only club admins." },
          403
        )
      : json(link("new"), 201)
  })
  render(
    <Provider store={store}>
      <CopyInviteButton wid="w" label="Copy the invite link" />
      <Toaster />
    </Provider>
  )
  fireEvent.click(screen.getByRole("button"))
  return {
    copied,
    newLinks: () => requests.filter((r) => r.method === "POST").length,
  }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it.each([
  ["copies the link that works", link("old"), "old", 0],
  ["turns one on first", null, "new", 1],
  ["replaces one that ran out", link("old", true), "new", 1],
])("%s", async (_what, invite, code, made) => {
  const { copied, newLinks } = open(invite)
  expect(
    await screen.findByText("Copied. Paste it into a message to send it.")
  ).toBeVisible()
  expect(screen.getByText(/It works until Wed 6 Jan/)).toBeVisible()
  expect(copied).toEqual([`${window.location.origin}/join/${code}`])
  expect(newLinks()).toBe(made)
})

it("says why when there is no link to copy", async () => {
  const { copied } = open(null, true)
  expect(await screen.findByText("Only club admins.")).toBeVisible()
  expect(copied).toEqual([])
})
