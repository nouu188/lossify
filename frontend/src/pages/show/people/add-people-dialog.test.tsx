import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import AddPeopleDialog from "@/pages/show/people/add-people-dialog"
import {
  aClubMember,
  aPerson,
  aShow,
  openShow,
  type World,
} from "@/pages/show/people/show-api.fixture"
import { useRemoval } from "@/pages/show/people/use-removal"
import { makeSong } from "@/pages/song/song.fixture"

function People() {
  const [open, setOpen] = useState(true)
  const { data } = useListSpaceMembersQuery("s")
  const { data: songs } = useListSongsQuery("s")
  const { remove } = useRemoval(aShow())
  return (
    <>
      <button onClick={() => void remove(data![0])}>Take out the first</button>
      <button onClick={() => setOpen(true)}>Open</button>
      <button onClick={() => setOpen(false)}>Browser back</button>
      {open && data && songs && (
        <AddPeopleDialog
          onClose={() => setOpen(false)}
          wid="w"
          space={aShow()}
          current={data}
          songs={songs}
        />
      )}
    </>
  )
}

const AN = aClubMember("Minh An", { showIds: ["last"] })
const BAO = aClubMember("Gia Bảo", {
  showIds: ["last"],
  capabilities: ["Bass"],
})
const THU = aClubMember("Hà Thu")
const TAM = aClubMember("Tam Lê", { role: "admin", showIds: ["s"] })

const open = async (changes: Partial<World> = {}) => {
  const opened = openShow(
    { club: [AN, BAO, THU, TAM], people: [aPerson("Tam Lê")], ...changes },
    <People />
  )
  const dialog = await screen.findByRole("dialog", { name: "Add people" })
  await within(dialog).findAllByRole("checkbox")
  return { ...opened, dialog }
}
const press = (name: string | RegExp, scope: HTMLElement = document.body) =>
  fireEvent.click(within(scope).getByRole("button", { name }))
const search = (text: string) =>
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: text } })

beforeEach(() => window.localStorage.clear())
afterEach(() => {
  cleanup()
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.unstubAllGlobals()
})

describe("the list", () => {
  it("says who is only invited, and shows nobody's address", async () => {
    await open({
      club: [
        AN,
        aClubMember("linh", {
          status: "invited",
          email: "linh@gmail.com",
          capabilities: [],
        }),
      ],
    })
    expect(screen.getByRole("checkbox", { name: /linh/ })).toHaveAccessibleName(
      /Invited$/
    )
    expect(
      screen.getByRole("checkbox", { name: /Minh An/ })
    ).toHaveAccessibleName(/Vocals$/)
    expect(screen.queryByText(/@/)).not.toBeInTheDocument()
  })

  it("puts who joined today first", async () => {
    const { dialog } = await open({
      club: [AN, aClubMember("Vy", { joinedAt: new Date().toISOString() })],
    })
    expect(
      within(dialog)
        .getAllByRole("checkbox")
        .map((box) => box.closest("section")?.querySelector("h3")?.textContent)
    ).toEqual(["Joined today", "Everyone else"])
  })

  it("picks the next match with Enter, and never unpicks", async () => {
    await open({
      club: [AN, BAO, THU, aClubMember("Vy", { capabilities: ["Bass"] })],
    })
    const enter = (text: string) => {
      search(text)
      fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" })
      expect(screen.getByRole("searchbox")).toHaveValue("")
    }
    enter("bass")
    expect(screen.getByRole("button", { name: "Add 1 person" })).toBeVisible()
    for (const text of ["bass", "vy"]) {
      enter(text)
      expect(screen.getByRole("button", { name: "Add 2 people" })).toBeVisible()
    }
    expect(screen.getByRole("checkbox", { name: /Gia Bảo/ })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: /Vy/ })).toBeChecked()
  })

  it("says that somebody is in the show already", async () => {
    await open()
    search("tam")
    expect(screen.getByText("Tam Lê is already in this show.")).toBeVisible()
  })
})

describe("ticks", () => {
  const isTicked = (name: RegExp) =>
    expect(screen.getByRole("checkbox", { name })).toBeChecked()

  it("stay while the dialog is closed, until Clear", async () => {
    const { dialog } = await open()
    fireEvent.click(screen.getByRole("checkbox", { name: /Hà Thu/ }))
    fireEvent.click(screen.getByRole("checkbox", { name: /Minh An/ }))
    fireEvent.click(within(dialog).getByText("Close", { selector: "button" }))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())

    press("Open")
    await screen.findByRole("button", { name: "Add 2 people" })
    isTicked(/Hà Thu/)
    press("Remove Hà Thu")
    expect(screen.getByRole("button", { name: "Add 1 person" })).toBeVisible()
    press("Clear")
    expect(screen.getByText("Nobody chosen yet")).toBeVisible()
  })

  it("take the people of another show who are still missing here", async () => {
    await open({
      shows: [aShow(), aShow({ id: "last", name: "Hẹn Gặp Lại" })],
      peopleOf: {
        last: ["Minh An", "Gia Bảo", "Tam Lê"].map((n) => aPerson(n)),
      },
    })
    const last = await screen.findByRole("button", { name: /^Hẹn Gặp Lại/ })
    expect(screen.queryByRole("button", { name: /^Tình Ca/ })).toBeNull()
    fireEvent.click(last)
    await waitFor(() =>
      expect(last).toHaveAccessibleName(/^Hẹn Gặp Lại, ?2 chosen$/)
    )
    isTicked(/Minh An/)
    isTicked(/Gia Bảo/)
    fireEvent.click(last)
    expect(screen.getByText("Nobody chosen yet")).toBeVisible()
  })

  it("come back with Undo, which takes exactly the added people out again", async () => {
    const { world, requests, step } = await addTwo()
    press("Undo", step)
    await screen.findByRole("button", { name: "Add 2 people" })
    isTicked(/Hà Thu/)
    isTicked(/Gia Bảo/)
    await waitFor(() =>
      expect(world.people.map((p) => p.name)).toEqual(["Tam Lê"])
    )
    expect(requests.filter((r) => r.url.endsWith("/take-back"))).toHaveLength(1)
    expect(screen.queryByText(/^Added/)).not.toBeInTheDocument()
  })
})

const addTwo = async () => {
  const opened = await open()
  fireEvent.click(screen.getByRole("checkbox", { name: /Hà Thu/ }))
  fireEvent.click(screen.getByRole("checkbox", { name: /Gia Bảo/ }))
  press("Add 2 people")
  const step = await screen.findByRole("dialog", {
    name: "Added 2 people to Tình Ca",
  })
  return { ...opened, step }
}

describe("after adding", () => {
  it("has a welcome for exactly these people", async () => {
    const writeText = vi.fn(() => Promise.resolve())
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    const { step } = await addTwo()
    expect(within(step).getByRole("button", { name: "Done" })).toHaveFocus()
    press("Copy a welcome message", step)
    expect(writeText).toHaveBeenCalledWith(
      expect.stringMatching(/^Hi Gia Bảo and Hà Thu\. You're now in Tình Ca, /)
    )
    expect(step).not.toHaveTextContent("Tam Lê")
  })

  it.each(["Done", "Browser back"])(
    "still offers Undo after %s, and the ticks come back with it",
    async (way) => {
      const { world } = await addTwo()
      fireEvent.click(screen.getByText(way))
      await screen.findByText("Added 2 people to Tình Ca")
      press("Undo")
      await waitFor(() => expect(world.people).toHaveLength(1))
      press("Open")
      await screen.findByRole("button", { name: "Add 2 people" })
    }
  )

  it("says who stays because they have something in the show by now", async () => {
    const { world, step } = await addTwo()
    world.busy = ["hà thu"]
    press("Undo", step)
    await screen.findByText("Hà Thu is still in Tình Ca")
    expect(world.people.map((p) => p.name)).toEqual(["Tam Lê", "Hà Thu"])
  })
})

describe("somebody who was just taken out", () => {
  const SONG = makeSong({
    id: "song",
    spaceId: "s",
    parts: [{ id: "bass", name: "Bass", memberIds: ["gia bảo"] }],
  })
  const takeOut = async (changes: Partial<World> = {}) => {
    const opened = await open({
      people: [aPerson("Gia Bảo", ["Bass"]), aPerson("Tam Lê")],
      songs: [SONG],
      ...changes,
    })
    // The dialog hides the page behind it from everything but the text.
    fireEvent.click(screen.getByText("Browser back"))
    fireEvent.click(screen.getByText("Take out the first"))
    await waitFor(() => expect(opened.world.people).toHaveLength(1))
    fireEvent.click(screen.getByText("Open"))
    const box = await screen.findByRole("checkbox", { name: /Gia Bảo/ })
    expect(box.closest("section")).toHaveTextContent("Just removed")
    fireEvent.click(box)
    return { ...opened, box }
  }

  it("comes back with their songs", async () => {
    const { world, box } = await takeOut()
    expect(box).toHaveAccessibleName(/Comes back to 1 song$/)
    press("Add 1 person")
    await screen.findByText("Gia Bảo is back in Tình Ca")
    expect(world.people.map((p) => p.name)).toEqual(["Tam Lê", "Gia Bảo"])
    expect(world.songs).toEqual([SONG])
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Add people" })
      ).not.toBeInTheDocument()
    )

    fireEvent.click(screen.getByText("Open"))
    await screen.findByRole("checkbox", { name: /Minh An/ })
    expect(screen.queryByText("Just removed")).not.toBeInTheDocument()
  })

  it("is added like anybody else when it is too late for that, and is told apart", async () => {
    const { world } = await takeOut({ restoreFails: true })
    press("Add 1 person")
    await screen.findByRole("dialog", { name: "Added Gia Bảo to Tình Ca" })
    await screen.findByText("Added Gia Bảo again, but without songs")
    expect(world.people.map((p) => p.name)).toEqual(["Tam Lê", "Gia Bảo"])
  })
})

describe("somebody who is not in the club", () => {
  const box = async () => {
    search("khoa")
    const title = await screen.findByRole("heading", {
      name: "There's nobody called “Khoa” in the club yet.",
    })
    return title.closest("section") as HTMLElement
  }

  it("needs a club admin while coordinators cannot invite", async () => {
    await open()
    const invite = await box()
    expect(invite).toHaveTextContent("Tam Lê can send it.")
    expect(
      within(invite).getByRole("button", { name: /a request$/ })
    ).toBeVisible()
    expect(within(invite).getAllByRole("button")).toHaveLength(1)
  })

  it("gets the link or an invitation by email from who may invite", async () => {
    await open({ me: { canInvite: true }, invite: "abc" })
    const invite = await box()
    expect(
      await within(invite).findByRole("button", { name: /the invite link$/ })
    ).toBeVisible()
    press("Add by email", invite)
    fireEvent.change(within(invite).getByLabelText("Their email address"), {
      target: { value: "khoa@x.org" },
    })
    press("Add", invite)
    await screen.findByText("Invited khoa@x.org")
    expect(screen.getByRole("searchbox")).toHaveValue("")
    expect(
      await screen.findByRole("button", { name: "Add 1 person" })
    ).toHaveFocus()
  })
})
