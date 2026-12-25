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
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { ListedMemberDto, PersonRefDto } from "@/contracts/api"
import { NOW } from "@/lib/overview.fixture"
import { FillFreeTime } from "@/pages/availability/fill-free-time"
import { FillFreeTimeButton } from "@/pages/availability/fill-free-time-button"
import { openFreeTime } from "@/pages/availability/free-time.fixture"

// The app loads the sheet when it is first opened. Here it comes before the first test, which would otherwise wait for
// it as well: on a busy computer that takes longer than the second that `findByRole` waits.
import "@/pages/availability/fill-free-time-dialog"

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const person = (name: string): PersonRefDto => ({
  memberId: name.toLowerCase(),
  name,
})

async function open(...names: string[]) {
  return openFor(names.map(person))
}
async function openFor(
  people: PersonRefDto[],
  members: Partial<ListedMemberDto>[] = []
) {
  const club = openFreeTime()
  club.members = members
  await club.signIn()
  const router = createMemoryRouter(
    [
      {
        element: (
          <FillFreeTime>
            <main id="main" tabIndex={-1}>
              <Outlet />
            </main>
          </FillFreeTime>
        ),
        children: [
          {
            path: "/",
            element: <FillFreeTimeButton people={people} />,
          },
          { path: "/other", element: null },
        ],
      },
    ],
    { initialEntries: ["/"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  const opener = screen.getByRole("button", { name: "Mark it for them" })
  opener.focus()
  fireEvent.click(opener)
  const dialog = within(await screen.findByRole("dialog"))
  await dialog.findByText("No free time marked yet")
  return { club, router, opener, dialog }
}
type Dialog = Awaited<ReturnType<typeof open>>["dialog"]
const evening = (dialog: Dialog) =>
  dialog.getByRole("button", { name: /^Sat 26 Dec, evening/ })
const closed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

const listed = async (dialog: Dialog) => {
  fireEvent.click(dialog.getByRole("combobox"))
  const names = await screen.findAllByRole("option")
  return names.map((name) => name.textContent)
}

it("goes from one person to the next by name, and knows who is done", async () => {
  const { club, dialog } = await open("Linh", "An", "Mai")
  expect(
    dialog.getByRole("heading", { name: "When is An free?" })
  ).toBeVisible()
  fireEvent.click(evening(dialog))
  await dialog.findByText("Added by Tam Lê")

  fireEvent.click(dialog.getByRole("button", { name: "Next person" }))
  expect(
    await dialog.findByRole("heading", { name: "When is Linh free?" })
  ).toBeVisible()
  await dialog.findByText("No free time marked yet")
  expect(club.hours("an")).toHaveLength(1)
  expect(club.hours("linh")).toEqual([])

  expect(
    dialog.getByRole("combobox", { name: "Person 2 of 3, choose someone else" })
  ).toBeVisible()
  // The place of the board is the same for everybody.
  expect(dialog.getByText(/^Changes are saved .* Linh can see/)).toBeVisible()
  expect(await listed(dialog)).toEqual(["An, done", "Linh", "Mai"])
})

it("says in the message whose week was cleared, and knows who is done when Undo is pressed later", async () => {
  const { club, dialog } = await open("An", "Linh")
  fireEvent.click(evening(dialog))
  await dialog.findByText("Added by Tam Lê")
  fireEvent.click(dialog.getByRole("button", { name: "Clear" }))
  await screen.findByText("Cleared this week, for An")
  await waitFor(() => expect(club.hours("an")).toEqual([]))
  fireEvent.click(dialog.getByRole("button", { name: "Next person" }))
  await dialog.findByRole("heading", { name: "When is Linh free?" })
  fireEvent.click(screen.getByRole("button", { name: "Undo", hidden: true }))
  await waitFor(() => expect(club.hours("an")).toHaveLength(1))
  expect(await listed(dialog)).toEqual(["An, done", "Linh"])
})

it("tells two people of one name apart, and who has not joined yet", async () => {
  const two = ["an-1", "an-2"].map((memberId) => ({ memberId, name: "An" }))
  const guest = { memberId: "guest", name: "guest" }
  const { dialog } = await openFor(
    [...two, guest],
    [
      { id: "an-1", name: "An", capabilities: ["Vocals"], email: "a@x.dev" },
      { id: "an-2", name: "An", capabilities: ["Bass"], email: "b@x.dev" },
      { id: "guest", name: "guest", capabilities: [], status: "invited" },
    ]
  )
  expect(
    await dialog.findByRole("heading", { name: "When is An (Vocals) free?" })
  ).toBeVisible()
  expect(await listed(dialog)).toEqual(["An (Vocals)", "An (Bass)", "guest"])
  const last = screen.getByRole("option", { name: "guest" })
  fireEvent.pointerDown(last, { pointerType: "touch" })
  fireEvent.click(last)
  expect(await dialog.findByText(/Once they join, guest can see/)).toBeVisible()
})

it("has no way on from the last person, and no list for one alone", async () => {
  const { dialog } = await open("An", "Linh")
  const next = dialog.getByRole("button", { name: "Next person" })
  act(() => next.focus())
  fireEvent.click(next)
  await waitFor(() => expect(next).not.toBeInTheDocument())
  // The button took the focus with it.
  const heading = dialog.getByRole("heading", { name: "When is Linh free?" })
  expect(heading.firstElementChild).toHaveFocus()
  cleanup()
  const { dialog: alone } = await open("An")
  expect(alone.queryByRole("combobox")).toBeNull()
  expect(alone.queryByRole("button", { name: "Next person" })).toBeNull()
})

it("closes with Done, and gives the keyboard back", async () => {
  const { dialog, opener } = await open("An")
  fireEvent.click(dialog.getByRole("button", { name: "Done" }))
  await closed()
  await waitFor(() => expect(opener).toHaveFocus())
})

it("closes when the page changes, and saves what was tapped", async () => {
  const { club, router, dialog } = await open("An")
  fireEvent.click(evening(dialog))
  await act(() => router.navigate("/other"))
  await closed()
  await waitFor(() => expect(club.hours("an")).toHaveLength(1))
  await act(() => router.navigate("/"))
  expect(screen.queryByRole("dialog")).toBeNull()
})

it("is not offered when nobody else is missing", () => {
  render(
    <Provider store={store}>
      <FillFreeTimeButton people={[]} />
    </Provider>
  )
  expect(screen.queryByRole("button")).toBeNull()
})
