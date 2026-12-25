import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { useRef } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { PersonSheets } from "@/pages/show/people/person-sheets"
import {
  aClubMember,
  aPerson,
  aShow,
  openShow,
  type World,
} from "@/pages/show/people/show-api.fixture"
import { usePersonSheets } from "@/pages/show/people/use-person-sheets"
import { makeSong } from "@/pages/song/song.fixture"

const part = (name: string, ...memberIds: string[]) => ({
  id: name,
  name,
  memberIds,
})
const SONG = makeSong({
  id: "song",
  spaceId: "s",
  title: "Tình Cờ",
  parts: [part("Vocals", "an", "nam"), part("Bass", "an")],
})

function Rows() {
  const { remove, chooseParts } = usePersonSheets()
  const { data = [] } = useListSpaceMembersQuery("s")
  return (
    <ul>
      {data.map((person) => (
        <li key={person.memberId}>
          <button>{person.name}</button>
          <button onClick={() => void remove(person)}>
            Out: {person.name}
          </button>
          <button onClick={() => chooseParts(person)}>
            Parts: {person.name}
          </button>
          <span>{person.capabilities.join(", ")}</span>
        </li>
      ))}
    </ul>
  )
}

function People() {
  const heading = useRef<HTMLHeadingElement>(null)
  const { data = [] } = useListSpaceMembersQuery("s")
  return (
    <PersonSheets space={aShow()} members={data} heading={heading}>
      <h2 ref={heading} tabIndex={-1}>
        People
      </h2>
      <Rows />
    </PersonSheets>
  )
}

const open = async (changes: Partial<World> = {}) => {
  const opened = openShow(
    {
      people: [
        aPerson("An"),
        aPerson("Nam"),
        aPerson("Lan", ["Bass"]),
        aPerson("Vy", [], { partsOpen: true }),
      ],
      songs: [SONG],
      ...changes,
    },
    <People />
  )
  await screen.findByRole("button", { name: "Out: An" })
  return opened
}

const press = (name: string | RegExp, scope: HTMLElement = document.body) => {
  const button = within(scope).getByRole("button", { name })
  button.focus()
  fireEvent.click(button)
}
/** Up to the second step of the sheet. */
const removeAn = async () => {
  press("Out: An")
  press(
    "Remove from show",
    await screen.findByRole("dialog", { name: /^Remove An/ })
  )
  return screen.findByRole("dialog", { name: /^An was removed from the show/ })
}

beforeEach(() => vi.stubGlobal("scrollTo", vi.fn()))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("removing somebody", () => {
  it("shows first what that leaves empty, and changes nothing when they stay", async () => {
    const { requests } = await open({ rehearsals: 2 })
    press("Out: An")
    const sheet = await screen.findByRole("dialog", {
      name: "Remove An from Tình Ca?",
    })
    expect(within(sheet).getByText("Will need someone")).toBeVisible()
    expect(within(sheet).getByText("Nam is still on this part")).toBeVisible()
    expect(
      within(sheet).getByText("An is needed at 2 upcoming rehearsals.")
    ).toBeVisible()
    press("Keep in the show", sheet)
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    expect(requests.some((r) => r.method === "DELETE")).toBe(false)
  })

  it("says what somebody else has to bring then", async () => {
    await open({ gear: ["Bass", "Cajon"], songs: [] })
    press("Out: An")
    const sheet = await screen.findByRole("dialog", { name: /^Remove An/ })
    expect(
      await within(sheet).findByText(
        "An is down to bring Bass and Cajon. Someone else will be needed for that."
      )
    ).toBeVisible()
  })

  it("goes on with who takes over. Undo stays until the first place is filled", async () => {
    const { world } = await open()
    const sheet = await removeAn()
    expect(sheet).toHaveAccessibleName(
      "An was removed from the show. 1 part to fill."
    )
    // The sheet goes on at once; the list behind it is told in the next frame (Redux Toolkit collects changes until then).
    await waitFor(() =>
      expect(screen.queryByText("Out: An")).not.toBeInTheDocument()
    )
    expect(within(sheet).getByRole("button", { name: "Undo" })).toBeVisible()

    press(/^Lan/, sheet)
    await waitFor(() =>
      expect(sheet).toHaveAccessibleName(
        "An was removed from the show. Every part has someone."
      )
    )
    await waitFor(() =>
      expect(world.songs[0].parts.map((p) => p.memberIds)).toEqual([
        ["nam"],
        ["lan"],
      ])
    )
    expect(
      within(sheet).queryByRole("button", { name: "Undo" })
    ).not.toBeInTheDocument()
    expect(
      within(sheet).getByRole("button", { name: /a message for Lan$/ })
    ).toBeVisible()
  })

  it("offers Undo once more when it is closed before anything is filled", async () => {
    const { world } = await open()
    press("Done", await removeAn())
    await screen.findByText("Removed An from Tình Ca")
    press("Undo")
    await screen.findByText("An is back in Tình Ca")
    expect(world.people.map((p) => p.name)).toContain("An")
    expect(world.songs).toEqual([SONG])
  })

  it("offers Undo also when the browser's Back takes the sheet away", async () => {
    const { world, leave } = await open()
    await removeAn()
    leave()
    await screen.findByText("Removed An from Tình Ca")
    press("Undo")
    await waitFor(() => expect(world.people.map((p) => p.name)).toContain("An"))
  })

  it("never offers them for the place they have just left", async () => {
    const drums = makeSong({
      ...SONG,
      parts: [part("Drums", "an")],
    })
    await open({
      songs: [drums],
      club: [aClubMember("An", { capabilities: ["Drums"] })],
    })
    const sheet = await removeAn()
    press("Choose someone", sheet)
    const list = await screen.findByRole("dialog", { name: "Who's on Drums?" })
    expect(
      await within(list).findByText("Nobody else in the club can do Drums.")
    ).toBeVisible()
    expect(within(list).queryByText("An")).not.toBeInTheDocument()
  })

  it("says so when somebody else was faster", async () => {
    const { world } = await open()
    press("Out: An")
    const sheet = await screen.findByRole("dialog", { name: /^Remove An/ })
    world.people = world.people.filter((p) => p.name !== "An")
    press("Remove from show", sheet)
    await screen.findByText("An was already removed from the show.")
    expect(sheet).not.toBeInTheDocument()
  })

  it("says no when the reader has been taken out of the show meanwhile, and not that they are gone", async () => {
    const { world, requests } = await open()
    world.refuses = "not-found"
    const lists = () =>
      requests.filter((r) => r.url.endsWith("/spaces/s/members")).length
    const before = lists()
    press("Out: An")
    await screen.findByText(
      "This isn't available any more, or you don't have access to it."
    )
    expect(screen.queryByText(/already removed/)).toBeNull()
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
    // And the page finds out by itself.
    await waitFor(() => expect(lists()).toBeGreaterThan(before))
  })

  it("closes the sheet when the server says no, and says it where it stays", async () => {
    const { world } = await open()
    press("Out: An")
    const sheet = await screen.findByRole("dialog", { name: /^Remove An/ })
    world.refuses = "not-found"
    press("Remove from show", sheet)
    await screen.findByText(
      "This isn't available any more, or you don't have access to it."
    )
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
  })

  it("says when Undo comes too late", async () => {
    await open({ restoreFails: true })
    const sheet = await removeAn()
    press("Undo", sheet)
    expect(
      await within(sheet).findByText(
        "This can no longer be undone. You can still add them again with “Add people”."
      )
    ).toBeVisible()
  })

  it("asks nothing when nothing depends on them, and goes on with the person next to them", async () => {
    await open()
    press("Out: Vy")
    await screen.findByText("Removed Vy from Tình Ca")
    expect(screen.queryByRole("dialog", { name: /Vy/ })).toHaveAttribute(
      "data-slot",
      "toast"
    )
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Lan" })).toHaveFocus()
    )
  })
})

describe("choosing parts for somebody", () => {
  it("saves every tap", async () => {
    const { world } = await open()
    const partsOfVy = () =>
      world.people.find((p) => p.name === "Vy")?.capabilities
    press("Parts: Vy")
    const sheet = await screen.findByRole("dialog", {
      name: "What does Vy sing or play?",
    })
    press("Bass", sheet)
    await waitFor(() => expect(partsOfVy()).toEqual(["Bass"]))
    press("Drums", sheet)
    await waitFor(() => expect(partsOfVy()).toEqual(["Bass", "Drums"]))
    press("Done", sheet)
    await waitFor(() => expect(sheet).not.toBeInTheDocument())
    expect(screen.getByText("Bass, Drums")).toBeVisible()
  })

  it("has nothing to tap once they have chosen for themselves", async () => {
    await open({
      people: [aPerson("An", ["Vocals"], { partsOpen: false })],
    })
    press("Parts: An")
    const sheet = await screen.findByRole("dialog", {
      name: "What does An sing or play?",
    })
    expect(
      within(sheet).getByText("An has just chosen these themselves: Vocals.")
    ).toBeVisible()
    expect(
      within(sheet).queryByRole("button", { name: "Vocals" })
    ).not.toBeInTheDocument()
  })
})
