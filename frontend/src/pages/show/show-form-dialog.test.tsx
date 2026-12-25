import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { useState } from "react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type {
  BackstagePictureDto,
  MembershipDto,
  SpaceDto,
  UpdateSpaceInput,
} from "@/contracts/api"
import { writeDraft } from "@/hooks/use-draft"
import { aPicture } from "@/pages/show/pictures/backstage.fixture"
import ShowFormDialog from "@/pages/show/show-form-dialog"
import { json, stubApi } from "@/test/api"
import { enterDate } from "@/test/fields"
import { inVietnamese } from "@/test/languages"

const opened: SpaceDto = {
  id: "s1",
  workspaceId: "w",
  name: "Tình Ca",
  description: "",
  eventAt: "2027-01-13T12:30:00.000Z",
  venue: "Hội trường A",
  cover: { ink: "lacquer", motif: "rays" },
  version: 1,
  memberCount: 0,
  lineupCount: 0,
  ideaCount: 0,
  myRole: "admin",
  canManage: true,
  mySongCount: 0,
  lineupSeconds: 0,
  lineupEstimated: false,
  lineup: [],
}
/** Meanwhile somebody else moved the show to another room and time. */
const newer: SpaceDto = {
  ...opened,
  venue: "Phòng C3",
  eventAt: "2027-01-13T13:15:00.000Z",
  version: 2,
}

function open() {
  const sent: UpdateSpaceInput[] = []
  stubApi(async (request) => {
    if (request.method === "GET") return json([])
    sent.push((await request.json()) as UpdateSpaceInput)
    return sent.length === 1
      ? json(
          {
            code: "conflict/stale-version",
            status: 409,
            title: "Conflict",
            current: newer,
          },
          409
        )
      : json(newer)
  })
  render(
    <Provider store={store}>
      <MemoryRouter>
        <ShowFormDialog open onOpenChange={vi.fn()} wid="w" space={opened} />
      </MemoryRouter>
    </Provider>
  )
  return sent
}

async function saveOnTop(sent: UpdateSpaceInput[]) {
  fireEvent.click(screen.getByRole("button", { name: "Save show" }))
  fireEvent.click(
    await screen.findByRole("button", { name: "Keep my changes" })
  )
  await waitFor(() => expect(sent).toHaveLength(2))
  return sent[1]
}

beforeEach(() =>
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
)
afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

it("puts only what you changed on top of somebody else's version", async () => {
  const sent = open()
  fireEvent.change(await screen.findByLabelText("Description"), {
    target: { value: "Mang theo nước" },
  })
  fireEvent.click(screen.getByRole("radio", { name: "Plum purple" }))
  expect(await saveOnTop(sent)).toMatchObject({
    version: 2,
    description: "Mang theo nước",
    cover: { ink: "plum", motif: "rays" },
    venue: "Phòng C3",
    eventAt: newer.eventAt,
  })
})

it("counts a restored draft as your changes", async () => {
  writeDraft("show-s1-v1", {
    name: "Tình Ca",
    date: "2027-01-13",
    time: "19:30",
    venue: "Hội trường A",
    description: "Từ bản nháp",
    cover: opened.cover,
  })
  const sent = open()
  expect(await screen.findByLabelText("Description")).toHaveValue("Từ bản nháp")
  expect(await saveOnTop(sent)).toMatchObject({
    version: 2,
    description: "Từ bản nháp",
    venue: "Phòng C3",
    eventAt: newer.eventAt,
  })
})

it("changes the language of an error too, and keeps what was typed", async () => {
  open()
  fireEvent.change(await screen.findByLabelText("Description"), {
    target: { value: "Mang theo nước" },
  })
  fireEvent.change(screen.getByDisplayValue("Tình Ca"), {
    target: { value: "" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Save show" }))
  expect(await screen.findByText("Enter a show name")).toBeInTheDocument()
  inVietnamese()
  expect(screen.getByText("Nhập tên chương trình")).toBeInTheDocument()
  expect(screen.queryByText("Enter a show name")).not.toBeInTheDocument()
  expect(screen.getByLabelText("Mô tả")).toHaveValue("Mang theo nước")
})

/** The page around the form: it goes when the show is gone for the reader. */
function Page({ space }: { space: SpaceDto }) {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button onClick={() => setOpen(false)}>The page goes</button>
      {open && (
        <ShowFormDialog open onOpenChange={setOpen} wid="w" space={space} />
      )}
      <Toaster />
    </>
  )
}
const openAs = (
  space: SpaceDto,
  answer: () => Response,
  me: Partial<MembershipDto> = {},
  pictures: BackstagePictureDto[] = []
) => {
  store.dispatch(api.util.resetApiState())
  const requests = stubApi((request) =>
    request.method !== "GET"
      ? answer()
      : request.url.endsWith("/api/me")
        ? json({
            user: { id: "u" },
            memberships: [{ workspaceId: "w", memberId: "me", ...me }],
          })
        : json(request.url.endsWith("/backstage") ? { pictures } : [])
  )
  render(
    <Provider store={store}>
      <MemoryRouter>
        <Page space={space} />
      </MemoryRouter>
    </Provider>
  )
  return () => requests.filter((r) => r.method !== "GET").length
}

it("says a refusal where it stays when the form goes", async () => {
  openAs(opened, () =>
    json(
      { status: 404, code: "x", title: "Not found", reason: "not-found" },
      404
    )
  )
  fireEvent.change(await screen.findByLabelText("Description"), {
    target: { value: "Mang theo nước" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Save show" }))
  const said = "This isn't available any more, or you don't have access to it."
  expect(await screen.findByText(said)).toBeVisible()
  fireEvent.click(screen.getByText("The page goes"))
  expect(screen.queryByLabelText("Description")).toBeNull()
  expect(screen.getByText(said)).toBeVisible()
})

const over = { ...opened, eventAt: "2026-01-10T12:30:00.000Z" }
const chooseDate = async (date: string) =>
  enterDate(await screen.findByLabelText("Date"), date)

it("sends show admins of a show that is over to a club admin for a new date", async () => {
  const sent = openAs(over, () => json(over))
  await chooseDate("13/1/2099")
  const ask = await screen.findByText("Ask a club admin to change the date.")
  expect(ask).toBeVisible()
  const saveIt = screen.getByRole("button", { name: "Save show" })
  expect(saveIt).toHaveAttribute("aria-disabled", "true")
  fireEvent.submit(saveIt.closest("[role=dialog]")!.querySelector("form")!)
  inVietnamese()
  expect(
    screen.getByText("Nhờ quản trị viên câu lạc bộ đổi ngày diễn.")
  ).toBeVisible()
  // A correction of the past is theirs to make.
  await act(async () =>
    enterDate(screen.getByLabelText("Ngày diễn"), "9/1/2026")
  )
  expect(saveIt).not.toHaveAttribute("aria-disabled")
  expect(sent()).toBe(0)
})

it("asks nobody to change a date that the show admin never touched", async () => {
  const moved = { ...opened, eventAt: "2026-01-10T12:30:00.000Z", version: 2 }
  store.dispatch(api.util.resetApiState())
  stubApi((request) =>
    request.method === "GET"
      ? json([])
      : json(
          {
            code: "conflict/stale-version",
            status: 409,
            title: "Conflict",
            current: moved,
          },
          409
        )
  )
  const form = (space: SpaceDto) => (
    <Provider store={store}>
      <MemoryRouter>
        <ShowFormDialog open onOpenChange={vi.fn()} wid="w" space={space} />
      </MemoryRouter>
    </Provider>
  )
  const page = render(form(opened))
  fireEvent.change(await screen.findByLabelText("Description"), {
    target: { value: "Mang theo nước" },
  })
  // Meanwhile a club admin gives the show a date that makes it over.
  page.rerender(form(moved))
  expect(screen.queryByText(/^Ask a club admin/)).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Save show" }))
  expect(
    await screen.findByRole("button", { name: "Keep my changes" })
  ).toBeVisible()
  expect(screen.queryByText(/^Ask a club admin/)).toBeNull()
})

it.each([
  ["member", "10/1/2026", /only a club admin can change it back\.$/],
  // They can.
  ["admin", "10/1/2026", /^This date is in the past\.$/],
] as const)(
  "says before saving who can change a past date back (club %s)",
  async (role, date, hint) => {
    openAs({ ...opened, eventAt: "2099-01-13T12:30:00.000Z" }, () => json({}), {
      role,
    })
    await chooseDate(date)
    expect(await screen.findByText(hint)).toBeVisible()
    if (role === "admin") return
    inVietnamese()
    expect(
      screen.getByText(/chỉ quản trị viên câu lạc bộ mới đổi lại được\.$/)
    ).toBeVisible()
  }
)

it("says that a date more than a month ago takes the backstage pictures away", async () => {
  const ahead = { ...opened, eventAt: "2099-01-13T12:30:00.000Z" }
  const plain = aPicture("plain", 1)
  const kept = aPicture("kept", 1, { isKept: true })
  // Nothing would go.
  openAs(ahead, () => json({}), { role: "admin" }, [kept])
  await chooseDate("10/1/2026")
  await act(() => new Promise((later) => setTimeout(later, 50)))
  expect(await screen.findByText("This date is in the past.")).toBeVisible()
  cleanup()

  openAs(ahead, () => json({}), { role: "admin" }, [plain, kept])
  await chooseDate("10/1/2026")
  expect(
    await screen.findByText(
      /^This date is in the past\. Its backstage pictures will be gone too/
    )
  ).toBeVisible()
  inVietnamese()
  expect(screen.getByText(/Ảnh hậu trường cũng sẽ mất/)).toBeVisible()
})

it("lets club admins give a show that is over a new date", async () => {
  const sent = openAs(over, () => json(over), { role: "admin" })
  await chooseDate("13/1/2099")
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Save show" })).toBeEnabled()
  )
  await waitFor(() =>
    expect(
      screen.queryByText("Ask a club admin to change the date.")
    ).toBeNull()
  )
  fireEvent.click(screen.getByRole("button", { name: "Save show" }))
  await waitFor(() => expect(sent()).toBe(1))
})

it("leaves the date of a new show open, and asks for it", async () => {
  const requests = stubApi(() => json([]))
  render(
    <Provider store={store}>
      <MemoryRouter>
        <ShowFormDialog open onOpenChange={vi.fn()} wid="w" />
      </MemoryRouter>
    </Provider>
  )
  const date = await screen.findByLabelText("Date")
  expect(date).toHaveValue("")
  fireEvent.change(screen.getByLabelText("Show name"), {
    target: { value: "Tình Ca" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Create show" }))
  expect(await screen.findByText("Choose a date")).toBeVisible()
  expect(requests.some(({ method }) => method === "POST")).toBe(false)
})
