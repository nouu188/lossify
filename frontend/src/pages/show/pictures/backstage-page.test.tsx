import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { because, type Because } from "@/contracts/problems"
import { fakeIndexedDb } from "@/features/backstage/fake-indexed-db.fixture"
import { SEEN, setWaiting } from "@/features/backstage/here"
import type { Held } from "@/features/backstage/queue"
import { NOW } from "@/lib/overview.fixture"
import { aPicture, theirs } from "@/pages/show/pictures/backstage.fixture"
import { anAlbum } from "@/pages/show/pictures/pictures.fixture"
import {
  button,
  closeShow,
  dock,
  openShow,
  squares,
  wait,
} from "@/pages/show/pictures/show-with-pictures.fixture"

afterEach(() => {
  cleanup()
  closeShow()
  localStorage.clear()
})

const row = () => screen.getByRole("region", { name: "Backstage" })
/** A toast is a dialog too. */
const full = () =>
  document.querySelector<HTMLElement>("[data-slot=picture-full]")!
const press = async (name: string | RegExp) => {
  fireEvent.click(button(name))
  await wait(400)
}
const asked = (requests: Request[], method: string) =>
  requests
    .filter((one) => one.method === method)
    .map(({ url }) => new URL(url).pathname)

describe("the row", () => {
  it("says who sees the pictures while there is none, and opens nothing", async () => {
    openShow({ albums: [], canManage: false, backstage: { mayAdd: true } })
    expect(
      await screen.findByText("Pictures for everyone in the show")
    ).toBeVisible()
    expect(within(row()).queryByRole("button", { name: /see/ })).toBeNull()
    expect(screen.getByText("No pictures yet")).toBeVisible()
  })

  it("is not there for somebody who may add none, while there is none", async () => {
    openShow({ albums: [], canManage: false })
    await screen.findByText("No pictures yet")
    expect(screen.queryByRole("region", { name: "Backstage" })).toBeNull()
  })

  it("counts what others added, and not what is one's own", async () => {
    openShow({ albums: [], canManage: false, backstage: theirs() })
    expect(await screen.findByText("2 new pictures")).toBeVisible()
    expect(button("Backstage, see 2 new pictures")).toBeVisible()
  })

  it("asks an admin for a picture of the stage, and reads it out with the button", async () => {
    openShow({ albums: [], backstage: theirs({ wantsStage: true }) })
    const line = await screen.findByText(/^Add one of the stage/)
    expect(button("Backstage, see 2 new pictures")).toHaveAccessibleDescription(
      line.textContent!
    )
  })
})

describe("the new ones", () => {
  it("open at the oldest, go on with a tap and close after the last", async () => {
    openShow({ albums: [], canManage: false, backstage: theirs() })
    await screen.findByText("2 new pictures")
    await press("Backstage, see 2 new pictures")
    expect(full()).toHaveAccessibleName("Backstage")
    expect(full()).toHaveTextContent("New: 1 of 2")
    expect(full()).toHaveTextContent("Minh An, 08:20")
    expect(full()).toHaveTextContent("Tap the picture to see the next one.")
    fireEvent.click(full().querySelector("img")!)
    await wait(100)
    expect(full()).toHaveTextContent("New: 2 of 2")
    expect(full()).not.toHaveTextContent("Tap the picture")
    fireEvent.click(full().querySelector("img")!)
    await wait(500)
    expect(full()).toBeNull()
    expect(screen.getByText("4 pictures")).toBeVisible()
    expect(JSON.parse(localStorage.getItem(SEEN)!)).toEqual({
      s: new Date(NOW - 30 * 60_000).toISOString(),
    })
  })

  it("leave the rest new when somebody stops half way", async () => {
    openShow({ albums: [], canManage: false, backstage: theirs() })
    await screen.findByText("2 new pictures")
    await press("Backstage, see 2 new pictures")
    await press("Exit full screen")
    expect(screen.getByText("1 new picture")).toBeVisible()
  })

  it("go on with the next one when somebody deletes the one that is open", async () => {
    const { now, refresh } = openShow({
      albums: [],
      canManage: false,
      backstage: theirs(),
    })
    await screen.findByText("2 new pictures")
    await press("Backstage, see 2 new pictures")
    now.backstage = {
      ...now.backstage,
      pictures: now.backstage.pictures.filter(({ id }) => id !== "one"),
    }
    refresh()
    await wait(300)
    expect(full()).toHaveTextContent("Minh An, 08:30")
    expect(screen.getByText("This picture was just deleted.")).toBeVisible()
  })
})

describe("the album", () => {
  it("stands open under the row when the show has no other album, by days", async () => {
    openShow({ albums: [], canManage: false, backstage: theirs() })
    await screen.findByText("2 new pictures")
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((one) => one.textContent)
    ).toEqual(["Wed 23 Dec3 pictures", "Sun 20 Dec1 picture"])
    expect(squares().map((one) => one.ariaLabel)).toEqual([
      "Picture 1 of 4, You, 08:10",
      "Picture 2 of 4, Minh An, 08:20",
      "Picture 3 of 4, Minh An, 08:30",
      "Picture 4 of 4, Bàn mixer, Minh An, 09:00",
    ])
  })

  it("has a page of its own beside albums from Drive, with the way back", async () => {
    const { router } = openShow({
      albums: [anAlbum()],
      canManage: false,
      backstage: theirs({ pictures: [aPicture("one", 3 * 24 * 60)] }),
    })
    await screen.findByText("1 picture")
    await press("Backstage, see the picture")
    expect(router.state.location.search).toBe("?album=backstage")
    expect(squares()).toHaveLength(1)
    expect(
      screen.getAllByRole("heading").map((one) => one.textContent)
    ).toEqual(["Pictures", "Backstage", "Sun 20 Dec1 picture"])
    expect(screen.queryByText(/ask Tam Lê/)).toBeNull()
    fireEvent.click(screen.getByRole("link", { name: "All albums" }))
    await wait(100)
    expect(squares()).toHaveLength(4)
  })

  it("opens a picture beside the page, with who took it", async () => {
    openShow({ albums: [], canManage: false, backstage: theirs() })
    await screen.findByText("2 new pictures")
    fireEvent.click(squares()[3])
    await wait(400)
    expect(dock()).toHaveTextContent("4 of 4")
    expect(dock()).toHaveTextContent("Bàn mixer, Minh An, 09:00")
    expect(dock()!.querySelector("img")?.getAttribute("src")).toMatch(
      "/api/spaces/s/backstage/old/"
    )
  })

  it("shows the kept ones alone when there are many", async () => {
    const pictures = Array.from({ length: 12 }, (_, i) =>
      aPicture(`p${i}`, 100 - i, { isKept: i < 2 })
    )
    openShow({ albums: [], backstage: theirs({ pictures }) })
    await screen.findByText("12 new pictures")
    fireEvent.click(button("Kept"))
    await wait(100)
    expect(squares()).toHaveLength(2)
    expect(
      screen.getByText(/^Kept pictures stay here until Jan 2029\. Download/)
    ).toBeVisible()
  })
})

describe("deleting", () => {
  const openFirst = async () => {
    await screen.findByText("2 new pictures")
    await press("Backstage, see 2 new pictures")
  }

  it("asks a member once before the picture of somebody else goes", async () => {
    const { requests } = openShow({
      albums: [],
      canManage: false,
      backstage: theirs(),
    })
    await openFirst()
    await press("Delete this picture")
    expect(screen.getByText(/without asking anyone/)).toBeVisible()
    expect(asked(requests, "DELETE")).toEqual([])
    await press("Delete picture")
    expect(asked(requests, "DELETE")).toEqual(["/api/spaces/s/backstage/one"])
  })

  it("asks an admin nothing, and Undo brings it back", async () => {
    const { requests } = openShow({ albums: [], backstage: theirs() })
    await openFirst()
    await press("Delete this picture")
    expect(asked(requests, "DELETE")).toEqual(["/api/spaces/s/backstage/one"])
    await press("Undo")
    expect(asked(requests, "POST")).toEqual([
      "/api/spaces/s/backstage/one/restore",
    ])
  })

  it("says that the way back failed, not that deleting did", async () => {
    const { now } = openShow({ albums: [], backstage: theirs() })
    await openFirst()
    await press("Delete this picture")
    now.refusal = { status: 500, code: "x" }
    await press("Undo")
    expect(screen.getByText("Couldn't undo this. Try again.")).toBeVisible()
  })
})

describe("keeping", () => {
  it("is for admins, and only while the others are still there", async () => {
    const { requests } = openShow({ albums: [], backstage: theirs() })
    await screen.findByText("2 new pictures")
    await press("Backstage, see 2 new pictures")
    await press("Keep")
    expect(asked(requests, "POST")).toEqual([
      "/api/spaces/s/backstage/one/keep",
    ])
    expect(await screen.findByText("This picture is kept.")).toBeVisible()
  })

  it("cannot be turned off once the others are gone: that would delete it", async () => {
    openShow({
      albums: [],
      backstage: theirs({ endsAt: new Date(NOW - 1).toISOString() }),
    })
    await screen.findByText("2 new pictures")
    await press("Backstage, see 2 new pictures")
    expect(within(full()).queryByRole("button", { name: "Keep" })).toBeNull()
  })

  it("is nothing for members", async () => {
    openShow({ albums: [], canManage: false, backstage: theirs() })
    await screen.findByText("2 new pictures")
    await press("Backstage, see 2 new pictures")
    expect(within(full()).queryByRole("button", { name: "Keep" })).toBeNull()
  })
})

it("shows admins what the last show at the same place has kept, only to look at", async () => {
  openShow({
    albums: [],
    backstage: theirs({
      before: {
        show: "Chào Tân Sinh Viên",
        cover: { ink: "leaf", motif: "rays" },
        pictures: [aPicture("stage", 40 * 24 * 60, { by: null, isKept: true })],
      },
    }),
  })
  expect(await screen.findByText("Chào Tân Sinh Viên, 1 picture")).toBeVisible()
  await press(/^Last time here/)
  expect(full()).toHaveTextContent("Fri 13 Nov 2026, 09:00")
  expect(
    within(full()).queryByRole("button", { name: "Delete this picture" })
  ).toBeNull()
})

it("leads to the camera on a phone that gives it to a page", async () => {
  openShow({ albums: [], canManage: false, backstage: { mayAdd: true } })
  await screen.findByText("No pictures yet")
  expect(screen.getByRole("link", { name: "Take a picture" })).toHaveAttribute(
    "href",
    "/app/shows/s/pictures/camera"
  )
})

describe("when the server has sent almost all it may this month", () => {
  const until = "2027-01-01"
  const addresses = (within: Element) =>
    [...within.querySelectorAll("img")].map((img) => img.getAttribute("src"))

  it("shows the small ones everywhere and says so, without the file of all", async () => {
    openShow({
      albums: [],
      backstage: theirs({ paused: { what: "large", until } }),
    })
    expect(
      await screen.findByText(
        /^Lossify has sent almost as many .* 1 January\.$/
      )
    ).toBeVisible()
    expect(squares()).toHaveLength(4)
    await press("More for Backstage")
    expect(screen.queryByRole("menuitem", { name: /^Download all/ })).toBeNull()
    fireEvent.keyDown(document.activeElement!, { key: "Escape" })
    await press("Backstage, see 2 new pictures")
    const small = "/api/spaces/s/backstage/one/small"
    expect(addresses(full())).toEqual([small, small])
  })

  it("asks for none at all once it is over, and a press leads to the reason", async () => {
    openShow({
      albums: [anAlbum()],
      canManage: false,
      backstage: theirs({ paused: { what: "all", until } }),
    })
    expect(await screen.findByText("2 new pictures")).toBeVisible()
    expect(addresses(row())).toEqual([])
    await press("Backstage, see 2 new pictures")
    expect(full()).toBeNull()
    expect(
      screen.getByText(/^Lossify has sent as many .* 1 January\.$/)
    ).toBeVisible()
    expect(screen.queryByText("No pictures yet")).toBeNull()
    expect(squares()).toHaveLength(0)
  })

  it("learns it from the list when one does not load, and shows the small one then", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["performance"] })
    const { now } = openShow({
      albums: [],
      canManage: false,
      backstage: theirs(),
    })
    await screen.findByText("2 new pictures")
    now.backstage = {
      ...now.backstage,
      paused: { what: "large", until },
    }
    await press("Backstage, see 2 new pictures")
    const sharp = () =>
      full().querySelector('img[src$="/backstage/one/picture"]')
    fireEvent.error(sharp()!)
    await waitFor(() => expect(sharp()).not.toBeNull(), { timeout: 4000 })
    fireEvent.error(sharp()!)
    await wait(300)
    expect(within(full()).queryByRole("alert")).toBeNull()
    expect(addresses(full())).toEqual([
      "/api/spaces/s/backstage/one/small",
      "/api/spaces/s/backstage/one/small",
    ])
    vi.useRealTimers()
  })
})

describe("a picture that the server refused", () => {
  const openRefused = async (because: Because) => {
    const db = fakeIndexedDb()
    const opened = openShow({
      albums: [],
      canManage: false,
      backstage: theirs(),
    })
    vi.stubGlobal("indexedDB", db.indexedDB)
    // Node's requests do not take the forms of jsdom, and nobody reads this one.
    vi.stubGlobal(
      "FormData",
      class {
        set() {}
      }
    )
    const held: Held = {
      id: "no",
      userId: "u",
      spaceId: "s",
      note: "",
      takenAt: NOW,
      isKept: false,
      picture: new ArrayBuffer(3),
      small: new ArrayBuffer(3),
      since: NOW,
      wasTried: true,
      state: "refused",
      because,
    }
    db.rows.set("no", held)
    setWaiting(true)
    await screen.findByText("1 picture couldn't be sent")
    await press("Backstage, see the picture that couldn't be sent")
    await waitFor(() => expect(full()).toHaveTextContent("Couldn't send it."))
    return { ...opened, db }
  }

  it("opens with its reason, although the device is read later than the list", async () => {
    const { db } = await openRefused(because("backstage/max", { max: 1000 }))
    expect(full()).toHaveTextContent(
      "Couldn't send it. A show can have up to 1000"
    )
    await press("Delete this picture")
    expect(full()).toBeNull()
    expect(db.rows.size).toBe(0)
  })

  it("goes on its way again when the person wants it, and stays before them", async () => {
    const { db, requests, now } = await openRefused(
      because("backstage/only-admins")
    )
    now.refusal = {
      status: 403,
      code: "forbidden",
      reason: "backstage/only-admins",
    }
    await press("Try again")
    expect(full()).toHaveTextContent("Couldn't send it.")
    // Said by the button, and not once more by the frame of the page.
    expect(
      screen.getByText(/^Couldn't send it\. In this club/, { selector: "h2" })
    ).toBeVisible()
    expect(
      screen.queryByText("1 picture couldn't be sent", { selector: "h2" })
    ).toBeNull()
    now.refusal = null
    await press("Try again")
    expect(asked(requests, "PUT")).toEqual([
      "/api/spaces/s/backstage/no",
      "/api/spaces/s/backstage/no",
    ])
    expect(db.rows.size).toBe(0)
    expect(screen.getByText("Everyone can see it now.")).toBeVisible()
    expect(screen.queryByText("This picture was just deleted.")).toBeNull()
    expect(full()).toHaveTextContent("You, 09:00")
    expect(
      within(full()).queryByRole("button", { name: "Try again" })
    ).toBeNull()
  })

  it("is not offered again when it is no picture", async () => {
    await openRefused(because("backstage/not-a-picture"))
    expect(
      within(full()).queryByRole("button", { name: "Try again" })
    ).toBeNull()
  })
})
