import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { fakeIndexedDb } from "@/features/backstage/fake-indexed-db.fixture"
import { forgetBackstage } from "@/features/backstage/here"
import { forgetPicked, pick } from "@/features/backstage/picked-files"
import { flush } from "@/features/backstage/queue"
import type { Files } from "@/features/backstage/small-picture"
import { PictureFull } from "@/features/pictures/picture-full"
import { theirs } from "@/pages/show/pictures/backstage.fixture"
import CameraPage from "@/pages/show/pictures/camera/camera-page"
import type { Print } from "@/pages/show/pictures/camera/taking"
import {
  button,
  closeShow,
  openShow,
  wait,
} from "@/pages/show/pictures/show-with-pictures.fixture"

const UNSEEN =
  "Nobody has seen this yet. Everyone in Tình Ca and club admins will be able to."

const UNSEEN_TOAST = "Nobody has seen the picture you just took."

const print = (count = 1, name = "p"): Print => {
  const face = document.createElement("canvas")
  const files = Promise.resolve({
    picture: new Blob(["big"]),
    small: new Blob(["small"]),
  } satisfies Files)
  return {
    pictures: Array.from({ length: count }, (_, i) => ({
      id: `${name}${i}`,
      takenAt: 1,
      files,
    })),
    face,
    note: "",
    isKept: false,
    isChosen: false,
    unusable: 0,
    hasTooMany: false,
  }
}

/** A picture that others have taken, on the whole screen. */
const oneOfOthers = {
  items: [
    { id: "x", small: "/s.jpg", sharp: "/l.jpg", title: "X", detail: null },
  ],
  at: 0,
  onAt: () => {},
  onClose: () => {},
  tap: "next",
} as const

// jsdom has no camera and draws nothing.
const device = vi.hoisted(() => ({
  camera: { isFront: false, stop: () => {} } as object,
  way: "finder",
  made: null as unknown,
}))
vi.mock("@/features/backstage/camera", () => ({
  openCamera: () => Promise.resolve(device.camera),
}))
vi.mock("@/features/backstage/camera-way", () => ({
  cameraWayHere: () => device.way,
}))
vi.mock("@/pages/show/pictures/camera/make-print", () => ({
  printOfVideo: () => Promise.resolve(print()),
  printOfFiles: () => Promise.resolve(device.made),
  faceOf: () => Promise.resolve(document.createElement("canvas")),
}))

let db: ReturnType<typeof fakeIndexedDb>
beforeEach(() => {
  db = fakeIndexedDb()
  device.camera = { isFront: false, stop: () => {} }
  device.way = "finder"
})
afterEach(async () => {
  // What is on its way ends before the clock and the storage go, or the next test would wait for it.
  await flush("u").catch(() => undefined)
  cleanup()
  // The page leaves a print here that nobody decided about.
  forgetPicked()
  closeShow()
  vi.restoreAllMocks()
  localStorage.clear()
})

const stubBrowser = () => {
  vi.stubGlobal("indexedDB", db.indexedDB)
  // The time of the test, not the real one.
  vi.spyOn(performance, "now").mockImplementation(() => Date.now())
}
const page = {
  path: "/app/shows/:spaceId/pictures/camera",
  element: <CameraPage />,
}
const open = (backstage = theirs(), more = {}) => {
  const opened = openShow({
    at: "pictures/camera",
    pages: [page],
    albums: [],
    canManage: false,
    backstage,
    ...more,
  })
  stubBrowser()
  return opened
}
const press = async (name: string, ms = 100) => {
  fireEvent.click(button(name))
  await wait(ms)
}
const shoot = async () => {
  await screen.findByRole("button", { name: "Take the picture" })
  await wait(50)
  await press("Take the picture")
}
const waiting = () => [...db.rows.values()]

describe("the camera", () => {
  it("says before anything else who sees the pictures", async () => {
    open()
    expect(
      await screen.findByText(
        "Everyone in Tình Ca and club admins can see pictures here."
      )
    ).toBeVisible()
  })

  it("lets nothing go before a press, and not in the moment of a double tap", async () => {
    open()
    await shoot()
    expect(
      screen.getByRole("img", { name: "The picture you just took" })
    ).toBeVisible()
    await press("Let everyone see it", 0)
    expect(waiting()).toEqual([])
    await wait(600)
    fireEvent.change(screen.getByPlaceholderText("Note (optional)"), {
      target: { value: " Bàn mixer " },
    })
    await press("Let everyone see it")
    expect(waiting()).toMatchObject([
      { id: "p0", spaceId: "s", userId: "u", note: "Bàn mixer", isKept: false },
    ])
    expect(button("Take the picture")).toBeVisible()
    expect(button("Undo")).toBeVisible()
  })

  it("discards, and brings back what was discarded", async () => {
    open()
    await shoot()
    await press("Discard")
    expect(
      screen.getByText(/^Picture discarded\./, { selector: "p" })
    ).toBeVisible()
    await press("Undo")
    expect(button("Let everyone see it")).toBeVisible()
    expect(waiting()).toEqual([])
  })

  it("keeps the picture of the stage on the day of the show, unless the admin says no", async () => {
    open(theirs({ wantsStage: true }), { canManage: true })
    await shoot()
    const box = screen.getByRole("checkbox", {
      name: "Keep until Jan 2029 for the next show here",
    })
    expect(box).toBeChecked()
    expect(screen.getByText(UNSEEN)).toBeVisible()
    await wait(600)
    await press("Let everyone see it")
    expect(waiting()).toMatchObject([{ isKept: true }])
  })

  it("says why there is no finder, and offers the camera of the phone", async () => {
    device.camera = { failed: "blocked" }
    open()
    expect(
      await screen.findByText(
        /^Your browser doesn't let Lossify use the camera/
      )
    ).toBeVisible()
    expect(button("Open the camera")).toBeVisible()
    expect(button("Your pictures, choose from your device")).toBeVisible()
  })

  it("asks whoever leaves without a decision", async () => {
    const { router } = open()
    await shoot()
    await wait(0)
    await router.navigate("/app/shows/s/people")
    await wait(100)
    expect(screen.getByText(UNSEEN_TOAST)).toBeVisible()
    expect(waiting()).toEqual([])
    await press("Let everyone see it")
    expect(waiting()).toHaveLength(1)
    // It went: the camera has nothing of it any more.
    await router.navigate("/app/shows/s/pictures/camera")
    await wait(100)
    expect(button("Take the picture")).toBeVisible()
  })

  it("does not ask over other pictures, and asks again after them", async () => {
    const { router } = open(theirs(), {
      pages: [
        page,
        { path: "/other", element: <PictureFull {...oneOfOthers} /> },
      ],
    })
    await shoot()
    await wait(0)
    await router.navigate("/other")
    await wait(400)
    expect(screen.queryByText(UNSEEN_TOAST)).toBeNull()
    await router.navigate("/app/shows/s/people")
    await wait(100)
    expect(screen.getByText(UNSEEN_TOAST)).toBeVisible()
    await press("Let everyone see it")
    expect(waiting()).toHaveLength(1)
    // Sent: there is nothing more to ask.
    await router.navigate("/other")
    await wait(100)
    await router.navigate("/app/shows/s/people")
    await wait(100)
    expect(screen.queryByText(UNSEEN_TOAST)).toBeNull()
  })

  it("still has the picture for whoever comes back, and not for the next person", async () => {
    const { router } = open()
    const leaveAndComeBack = async (meanwhile = () => {}) => {
      await router.navigate("/app/shows/s/people")
      await wait(100)
      meanwhile()
      await router.navigate("/app/shows/s/pictures/camera")
      await wait(100)
    }
    await shoot()
    fireEvent.change(screen.getByPlaceholderText("Note (optional)"), {
      target: { value: "Bàn mixer" },
    })
    await leaveAndComeBack()
    expect(screen.getByDisplayValue("Bàn mixer")).toBeVisible()
    expect(screen.getByRole("status")).toHaveTextContent("The picture is back.")
    expect(screen.queryByText(UNSEEN_TOAST)).toBeNull()
    await leaveAndComeBack(forgetBackstage)
    expect(button("Take the picture")).toBeVisible()
  })

  it("asks before a picture goes with the closed tab", async () => {
    open()
    const isAsked = () => {
      const event = new Event("beforeunload", { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    await shoot()
    expect(isAsked()).toBe(true)
    await press("Discard")
    expect(isAsked()).toBe(false)
  })

  it("reads out with the solid button who will see the picture", async () => {
    open()
    await shoot()
    expect(button("Let everyone see it")).toHaveAccessibleDescription(UNSEEN)
    expect(screen.getByRole("status")).toHaveTextContent("Picture taken.")
  })

  it("closes after a refusal, when nobody but admins may add any now", async () => {
    const { now } = open()
    // Node's requests do not take the forms of jsdom, and nobody reads this one.
    vi.stubGlobal(
      "FormData",
      class {
        set() {}
      }
    )
    await shoot()
    await wait(600)
    now.backstage = { ...now.backstage, mayAdd: false }
    now.refusal = {
      status: 403,
      code: "forbidden",
      reason: "backstage/only-admins",
    }
    await press("Let everyone see it", 300)
    expect(
      await screen.findByText(/^Couldn't send it\./, { selector: "p" })
    ).toBeVisible()
    expect(
      screen.getByText(/^In this club, only show admins add/)
    ).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "Take the picture" })
    ).toBeNull()
  })

  it("keeps an undecided picture when only admins may add any from now on", async () => {
    const { now, refresh } = open()
    await shoot()
    now.backstage = { ...now.backstage, mayAdd: false }
    refresh()
    await wait(200)
    expect(
      screen.getByText(/only show admins add backstage pictures/)
    ).toBeVisible()
    expect(screen.queryByText("Let everyone see it")).toBeNull()
    expect(button("Download")).toBeVisible()
  })

  it("is not for somebody who may add none", async () => {
    const { router } = open(theirs({ mayAdd: false }))
    await wait(300)
    expect(router.state.location.search).toBe("?album=backstage")
  })
})

it("cuts the name of a show that would push the keys down", async () => {
  const { now, refresh } = open()
  await screen.findByRole("button", { name: "Take the picture" })
  now.space = { ...now.space, name: "Đêm nhạc ".repeat(8).trim() }
  refresh()
  await wait(200)
  expect(
    screen.getByText(/^Everyone in (Đêm nhạc ){4}Đêm… and club admins/)
  ).toBeVisible()
})

describe("pictures of the device", () => {
  it("lie under one note, and the page closes with the decision", async () => {
    device.way = "files"
    device.made = { ...print(3), isChosen: true, unusable: 1 }
    const { router } = openShow({
      pages: [page],
      albums: [],
      canManage: false,
      backstage: theirs(),
    })
    stubBrowser()
    await screen.findByText("2 new pictures")
    pick("s", { files: [new File([], "a.jpg")] })
    await router.navigate("/app/shows/s/pictures/camera", {
      state: { from: "/app/shows/s/pictures" },
    })
    await wait(200)
    expect(button("See 3 pictures")).toBeVisible()
    expect(screen.getByRole("status")).toHaveTextContent("3 pictures chosen.")
    expect(
      screen.getByText(
        /^1 file can't be used, so it isn't here\. Nobody has seen these yet\./
      )
    ).toBeVisible()
    await wait(600)
    await press("Let everyone see it", 300)
    expect(router.state.location.pathname).toBe("/app/shows/s/pictures")
    expect(waiting()).toHaveLength(3)
    // The toast stands on the page below, and Undo opens the print again.
    await press("Undo", 400)
    expect(router.state.location.pathname).toBe("/app/shows/s/pictures/camera")
    expect(button("Discard all 3")).toBeVisible()
  })

  it("are named in the question when somebody leaves without a decision", async () => {
    device.way = "files"
    device.made = { ...print(3), isChosen: true }
    const { router } = open()
    pick("s", { files: [new File([], "a.jpg")] })
    await screen.findByRole("button", { name: "See 3 pictures" })
    await wait(50)
    await router.navigate("/app/shows/s/people")
    await wait(100)
    expect(
      screen.getByText("Nobody has seen the 3 pictures you just chose.")
    ).toBeVisible()
  })

  it("are looked at one by one, and one of them can stay out", async () => {
    device.way = "files"
    device.made = { ...print(2, "one"), isChosen: true }
    open()
    pick("s", { files: [new File([], "a.jpg")] })
    const full = () =>
      document.querySelector<HTMLElement>("[data-slot=picture-full]")!
    await wait(200)
    await press("See 2 pictures", 400)
    await waitFor(() => expect(full()).toHaveTextContent("1 of 2"))
    fireEvent.click(within(full()).getByRole("button", { name: "Discard" }))
    await wait(100)
    // Of the last one the bin on the page decides.
    expect(within(full()).queryByRole("button", { name: "Discard" })).toBeNull()
    await press("Undo")
    expect(full()).toHaveTextContent("1 of 2")
    fireEvent.click(within(full()).getByRole("button", { name: "Discard" }))
    await wait(100)
    await press("Exit full screen", 400)
    expect(full()).toBeNull()
    await wait(600)
    await press("Let everyone see it", 300)
    expect(waiting()).toMatchObject([{ id: "one1" }])
  })

  it("take away Undo of those before them", async () => {
    device.way = "files"
    device.made = { ...print(1, "first"), isChosen: true }
    const { router } = open()
    pick("s", { files: [new File([], "a.jpg")] })
    await wait(800)
    await press("Let everyone see it", 300)
    expect(screen.getByRole("button", { name: "Undo" })).toBeVisible()
    pick("s", { files: [new File([], "b.jpg")] })
    await router.navigate("/app/shows/s/pictures/camera")
    await wait(400)
    expect(button("Let everyone see it")).toBeVisible()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("that no browser can read are said, and nothing is lost", async () => {
    device.way = "files"
    device.made = { unusable: 2 }
    open()
    pick("s", { files: [new File([], "a.heic")] })
    expect(
      await screen.findByText("2 files can't be used, so they aren't here.")
    ).toBeVisible()
    expect(button("Choose pictures")).toBeVisible()
  })
})
