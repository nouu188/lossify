import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { RehearsalDto } from "@/contracts/api"
import { HOUR } from "@/contracts/logic"
import { useRehearsalForm } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import { useSaveRehearsal } from "@/pages/show/rehearsals/planner/use-save-rehearsal"
import { json, stubApi } from "@/test/api"

const timeZone = "Asia/Ho_Chi_Minh"
const SONG = "0196a000-0000-7000-8000-000000000001"
const v1 = {
  id: "r1",
  spaceId: "s1",
  startsAt: "2030-12-03T12:00:00.000Z",
  endsAt: "2030-12-03T14:00:00.000Z",
  location: "Hội trường A",
  note: "",
  fullCast: false,
  songIds: [SONG],
  replies: [],
  version: 1,
} as unknown as RehearsalDto
const v2: RehearsalDto = { ...v1, location: "Phòng nhạc C3", version: 2 }

const wrapper = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>
    <MemoryRouter>{children}</MemoryRouter>
  </Provider>
)
const open = (rehearsal?: RehearsalDto, prefillSongIds: string[] = []) =>
  renderHook(
    ({ rehearsal }) => {
      const form = useRehearsalForm({
        spaceId: "s1",
        rehearsal,
        prefillSongIds,
        timeZone,
      })
      return {
        ...form,
        saving: useSaveRehearsal({
          spaceId: "s1",
          rehearsal,
          timeZone,
          listHref: "/",
          form,
        }),
      }
    },
    { wrapper, initialProps: { rehearsal } }
  )

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  window.sessionStorage.clear()
})

describe("a newer version from somebody else", () => {
  it("shows quietly while nothing was typed", () => {
    const { result, rerender } = open(v1)
    rerender({ rehearsal: v2 })
    expect(result.current.values.location).toBe("Phòng nhạc C3")
    expect(result.current.saving.newer).toBeNull()
  })

  it("asks once something was typed, and keeps both changes", async () => {
    const requests = stubApi(async (request) =>
      json({
        rehearsal: { ...v2, ...(await request.clone().json()) },
        warnings: [],
      })
    )
    const { result, rerender } = open(v1)
    act(() => result.current.change({ note: "Mang dây" }))
    rerender({ rehearsal: v2 })
    expect(result.current.saving.newer).toBe(v2)
    expect(result.current.values.location).toBe("Hội trường A")

    await act(async () =>
      result.current.saving.save(result.current.continueFrom(v2, true), v2)
    )
    expect(result.current.values).toMatchObject({
      location: "Phòng nhạc C3",
      note: "Mang dây",
    })
    expect(await requests[0].json()).toMatchObject({
      location: "Phòng nhạc C3",
      note: "Mang dây",
      version: 2,
    })
    // The other person moved it, not this save.
    expect(result.current.saving.saved?.previous).toBeNull()
  })

  it("asks when the server refuses the old version", async () => {
    stubApi(() =>
      json(
        {
          status: 409,
          code: "conflict/stale-version",
          title: "Changed",
          current: v2,
        },
        409
      )
    )
    const { result } = open(v1)
    act(() => result.current.change({ note: "Mang dây" }))
    await act(async () => result.current.saving.save(result.current.values))
    expect(result.current.saving.newer).toMatchObject({ version: 2 })
  })
})

describe("the draft of a new rehearsal", () => {
  const type = (prefill?: string[]) => {
    const page = open(undefined, prefill)
    act(() => page.result.current.change({ location: "Phòng CLB" }))
    page.unmount()
  }

  it("comes back on a later visit, for instance after signing in again", async () => {
    type()
    const { result } = open()
    await waitFor(() =>
      expect(result.current.values.location).toBe("Phòng CLB")
    )
    expect(result.current.isDirty).toBe(true)
  })

  it("takes the offer to start over with it when somebody leaves", async () => {
    const offer = () => screen.queryByRole("button", { name: "Start over" })
    render(<Toaster />)
    type()
    const page = open()
    await waitFor(() => expect(offer()).toBeVisible())
    page.unmount()
    await waitFor(() => expect(offer()).toBeNull())
  })

  it("is gone after an hour", () => {
    vi.useFakeTimers({ now: 0, toFake: ["Date"] })
    type()
    vi.setSystemTime(HOUR)
    expect(open().result.current.values.location).toBe("")
  })

  it("belongs to the songs it was started with", () => {
    type([SONG])
    expect(open().result.current.values.location).toBe("")
    expect(open(undefined, [SONG]).result.current.values).toMatchObject({
      location: "Phòng CLB",
      songIds: [SONG],
    })
  })
})
