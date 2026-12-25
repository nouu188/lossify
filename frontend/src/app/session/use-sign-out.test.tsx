import {
  act,
  cleanup,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { MemoryRouter, useLocation } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useSignOut } from "@/app/session/use-sign-out"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import { readDraft, writeDraft } from "@/hooks/use-draft"
import { notify } from "@/lib/notify"
import { saveLineup, savedLineup } from "@/lib/stage-memory"
import { json, stubApi } from "@/test/api"

const wrapper = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>
    <MemoryRouter initialEntries={["/app/me"]}>{children}</MemoryRouter>
    <Toaster />
  </Provider>
)
const setup = (next?: string) =>
  renderHook(() => ({ ...useSignOut(next), path: useLocation().pathname }), {
    wrapper,
  })

beforeEach(() => {
  writeDraft("song", { title: "Diễm Xưa" })
  saveLineup("show", {
    savedAt: 1,
    showName: "Acoustic Night",
    memberId: "me",
    order: [],
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

describe("useSignOut", () => {
  it("clears what the person left on the device and opens the login page", async () => {
    const requests = stubApi(() => new Response(null, { status: 204 }))
    const { result } = setup()
    await act(() => result.current.signOut())

    expect(new URL(requests[0].url).pathname).toBe("/api/auth/logout")
    expect(result.current.path).toBe("/login")
    expect(readDraft("song")).toBeNull()
    expect(savedLineup("show")).toBeNull()
  })

  it("takes the messages of the last person away: the next one could press Undo", async () => {
    stubApi(() => new Response(null, { status: 204 }))
    const { result } = setup()
    act(() => void notify.undo("Changed 5 days", () => {}))
    expect(await screen.findByRole("button", { name: "Undo" })).toBeVisible()
    await act(() => result.current.signOut())
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
    )
  })

  it("can stay on a page that is for people without an account too", async () => {
    stubApi(() => new Response(null, { status: 204 }))
    const { result } = setup("/join/abc")
    await act(() => result.current.signOut())
    expect(result.current.path).toBe("/join/abc")
    expect(readDraft("song")).toBeNull()
  })

  it("can end every session", async () => {
    const requests = stubApi(() => new Response(null, { status: 204 }))
    const { result } = setup()
    await act(() => result.current.signOut({ everywhere: true }))
    expect(new URL(requests[0].url).pathname).toBe(
      "/api/auth/logout-everywhere"
    )
    expect(result.current.path).toBe("/login")
  })

  it("says why nobody can be signed out everywhere while nothing can be saved", async () => {
    stubApi(() =>
      json({ status: 503, code: "unavailable", reason: "database-full" }, 503)
    )
    const { result } = setup()
    await act(() => result.current.signOut({ everywhere: true }))
    expect(result.current.path).toBe("/app/me")
    expect(
      await screen.findByText(/free plan of the database is used up/)
    ).toBeVisible()
    expect(screen.queryByText(/Check your connection/)).toBeNull()
  })

  it("stays, keeps everything and offers to try again when the server did not confirm", async () => {
    let works = false
    stubApi(() => json(null, works ? 200 : 503))
    const { result } = setup()
    await act(() => result.current.signOut())

    expect(result.current.path).toBe("/app/me")
    expect(readDraft("song")).toEqual({ title: "Diễm Xưa" })
    expect(savedLineup("show")).not.toBeNull()
    expect(
      await screen.findByText(
        "Couldn't sign you out. Check your connection and try again."
      )
    ).toBeVisible()

    works = true
    act(() => screen.getByRole("button", { name: "Try again" }).click())
    await waitFor(() => expect(result.current.path).toBe("/login"))
  })
})
