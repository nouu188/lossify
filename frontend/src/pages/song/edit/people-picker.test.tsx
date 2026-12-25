import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { PeoplePicker } from "@/pages/song/edit/people-picker"
import { AN, MEMBERS, NGOC } from "@/pages/song/song.fixture"
import { json, stubApi } from "@/test/api"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setup({
  value = [AN],
  members = MEMBERS,
  part = "Bass",
  oneTap = false,
  onRemovePart,
}: {
  value?: string[]
  members?: typeof MEMBERS
  part?: string
  oneTap?: boolean
  onRemovePart?: () => void
} = {}) {
  const onClose = vi.fn()
  const onChange = vi.fn()
  const onNewcomer = vi.fn()
  const picker = (current: string[]) => (
    <Provider store={store}>
      <MemoryRouter initialEntries={["/app/shows/show-1/lineup"]}>
        <Routes>
          <Route
            path="/app/shows/:spaceId/lineup"
            element={
              <PeoplePicker
                trigger={<button type="button" />}
                part={part}
                value={current}
                onChange={onChange}
                onClose={onClose}
                onNewcomer={onNewcomer}
                onRemovePart={onRemovePart}
                oneTap={oneTap}
                members={members}
                songs={[]}
                songParts={[{ name: "Vocals", memberIds: [AN] }]}
                meId={AN}
              >
                Change
              </PeoplePicker>
            }
          />
          <Route path="/app/shows/:spaceId/people" element={<h1>People</h1>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )
  const view = render(picker(value))
  fireEvent.click(screen.getByRole("button", { name: "Change" }))
  return {
    onClose,
    onChange,
    onNewcomer,
    /** What someone else saves while the list is open. */
    receive: (current: string[]) => view.rerender(picker(current)),
    tick: (name: RegExp) =>
      fireEvent.click(screen.getByRole("checkbox", { name })),
    close: () => fireEvent.click(screen.getByRole("button", { name: "Done" })),
    escape: () =>
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }),
    closed: () =>
      waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      ),
  }
}

describe("PeoplePicker", () => {
  it("removes the part itself, and what is ticked by then is not saved", async () => {
    const onRemovePart = vi.fn()
    const { tick, closed, onClose } = setup({ onRemovePart })
    tick(/Mỹ Ngọc/)
    fireEvent.click(
      screen.getByRole("button", { name: "Remove this part from the song" })
    )
    await closed()
    expect(onRemovePart).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()
  })

  it("does not offer that for a part the song does not have", () => {
    setup()
    expect(
      screen.queryByRole("button", { name: /Remove this part/ })
    ).not.toBeInTheDocument()
  })

  it("is a dialog named after the part", async () => {
    setup()
    expect(
      await screen.findByRole("dialog", { name: "Who's on Bass?" })
    ).toBeInTheDocument()
  })

  it("says who is on the part, who can play it and what others do in this song", () => {
    setup({ value: [] })
    const group = (name: string) =>
      within(screen.getByRole("region", { name })).getByRole("checkbox")
    expect(group("Can do this part")).toHaveAccessibleName(/Mỹ Ngọc/)
    expect(group("Everyone else")).toHaveAccessibleName(/Also on Vocals/)
  })

  it("reports nothing when nothing was ticked, also when someone else changed the part", async () => {
    const { onClose, receive, close, closed } = setup()
    receive([AN, NGOC])
    expect(screen.getByRole("checkbox", { name: /Mỹ Ngọc/ })).toBeChecked()
    close()
    await closed()
    expect(onClose).not.toHaveBeenCalled()
  })

  it("puts what was ticked on top of what someone else changed", async () => {
    const { onClose, receive, tick, close } = setup()
    tick(/Minh An/)
    receive([AN, NGOC])
    expect(screen.getByRole("checkbox", { name: /Minh An/ })).not.toBeChecked()
    close()
    await waitFor(() => expect(onClose).toHaveBeenCalledExactlyOnceWith([NGOC]))
  })

  it("forgets the ticks on Escape", async () => {
    const { onClose, onChange, tick, escape, closed } = setup()
    tick(/Mỹ Ngọc/)
    escape()
    await closed()
    expect(onClose).not.toHaveBeenCalled()
    // A form that took every tick along gets the old list back.
    expect(onChange).toHaveBeenLastCalledWith([AN])
  })

  it("ticks the first match on Enter and is ready for the next name", async () => {
    const more = Array.from({ length: 8 }, (_, i) => ({
      ...MEMBERS[0],
      memberId: `more-${i}`,
      name: `Người ${i}`,
      capabilities: [],
    }))
    const { onClose } = setup({ value: [], members: [...MEMBERS, ...more] })
    const search = screen.getByRole("searchbox", { name: "Search people" })
    fireEvent.change(search, { target: { value: "ngoc" } })
    fireEvent.keyDown(search, { key: "Enter" })
    expect(search).toHaveValue("")
    expect(screen.getByRole("checkbox", { name: /Mỹ Ngọc/ })).toBeChecked()
    fireEvent.keyDown(search, { key: "Enter" })
    await waitFor(() => expect(onClose).toHaveBeenCalledExactlyOnceWith([NGOC]))
  })

  describe("with one tap", () => {
    const names = () => screen.queryByRole("button", { name: /^Mỹ Ngọc/ })

    it("fills an empty place and closes", async () => {
      const { onClose, closed } = setup({ value: [], oneTap: true })
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
      fireEvent.click(names()!)
      await closed()
      expect(onClose).toHaveBeenCalledExactlyOnceWith([NGOC])
    })

    it("keeps whoever somebody else put there while the list was open", async () => {
      const { onClose, receive, closed } = setup({ value: [], oneTap: true })
      receive([AN])
      fireEvent.click(names()!)
      await closed()
      expect(onClose).toHaveBeenCalledExactlyOnceWith([AN, NGOC])
    })

    it("takes several on request", async () => {
      const { onClose, tick, close } = setup({ value: [], oneTap: true })
      fireEvent.click(screen.getByRole("button", { name: "Choose several" }))
      tick(/Mỹ Ngọc/)
      tick(/Minh An/)
      close()
      await waitFor(() =>
        expect(onClose).toHaveBeenCalledExactlyOnceWith([NGOC, AN])
      )
    })

    it("has ticks where somebody is already", () => {
      setup({ oneTap: true })
      expect(names()).not.toBeInTheDocument()
      expect(
        screen.getByRole("checkbox", { name: /Mỹ Ngọc/ })
      ).toBeInTheDocument()
    })
  })

  it("offers people from the club when nobody in the show can play the part", async () => {
    const person = {
      id: "vy",
      name: "Vy",
      avatarUrl: null,
      capabilities: ["Violin"],
      status: "active",
    }
    stubApi((request) =>
      json(
        request.url.endsWith("/me")
          ? {
              user: {},
              memberships: [
                { workspaceId: "w", memberId: AN, seesMembers: true },
              ],
            }
          : [person]
      )
    )
    const { onNewcomer } = setup({ value: [], part: "Violin" })
    fireEvent.click(await screen.findByRole("button", { name: /Vy/ }))
    expect(onNewcomer).toHaveBeenCalledExactlyOnceWith(person)
  })

  it("leads to the show's people when there is nobody else to pick, and keeps what was ticked", async () => {
    const { onClose, tick } = setup({ value: [], members: [MEMBERS[0]] })
    tick(/Minh An/)
    fireEvent.click(
      screen.getByRole("link", { name: "Add people to the show" })
    )
    expect(
      await screen.findByRole("heading", { name: "People" })
    ).toBeInTheDocument()
    expect(onClose).toHaveBeenCalledExactlyOnceWith([AN])
  })
})
