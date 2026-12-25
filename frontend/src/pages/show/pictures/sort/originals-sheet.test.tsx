import { cleanup, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { askedOriginals, forgetOriginals } from "@/lib/originals"
import {
  aSort,
  picture,
  sorted,
  upTo,
} from "@/pages/show/pictures/pictures.fixture"
import {
  button,
  closeShow,
  openShow,
  wait,
  type Show,
} from "@/pages/show/pictures/show-with-pictures.fixture"

// Each frame is a whole window to jsdom.
vi.setConfig({ testTimeout: 20_000 })

const frames = () => [...document.querySelectorAll("iframe")]
const idOf = ({ src }: HTMLIFrameElement) => new URL(src).searchParams.get("id")

afterEach(() => {
  cleanup()
  closeShow()
  localStorage.clear()
  frames().forEach((frame) => frame.remove())
})

const open = async (show: Show = {}) => {
  const opened = openShow({
    sort: aSort({ seen: 45, chosen: 45 }),
    sorted: sorted("choose", ...upTo(45)),
    ...show,
  })
  await wait(100)
  fireEvent.click(button("Get the originals"))
  await screen.findByRole("dialog")
  return opened
}
const press = async (name: string) => {
  fireEvent.click(button(name))
  // Twenty files, 0.7 s apart.
  await wait(14_500)
}

it("takes three presses for 45 pictures, one after the other", async () => {
  await open()
  fireEvent.click(button("Download 20"))
  await wait(100)
  expect(frames()).toHaveLength(1)
  expect(button("Downloading…")).toBeVisible()
  await wait(14_400)
  expect(frames()).toHaveLength(20)
  expect(screen.getByText(/25 not downloaded/)).toBeVisible()
  await press("Download the next 20")
  await press("Download the last 5")
  expect(frames().map(idOf)).toEqual(upTo(45).map(picture))
  expect(
    screen.getByText("You've asked for all 45 on this computer.")
  ).toBeVisible()
  expect(
    screen.queryByRole("button", { name: /^Download the (next|last)/ })
  ).toBeNull()
})

it("asks for the new ones only when somebody comes back another day", async () => {
  await open()
  await press("Download 20")
  cleanup()
  closeShow()
  frames().forEach((frame) => frame.remove())
  await open()
  await press("Download the next 20")
  expect(idOf(frames()[0])).toBe(picture(21))
  // From the first one, at once.
  fireEvent.click(button("Start again"))
  await wait(50)
  expect(button("Downloading…")).toHaveFocus()
  expect(idOf(frames().at(-1)!)).toBe(picture(1))
  await wait(14_500)
  expect(button("Download the next 20")).toBeVisible()
})

it("remembers only what it has asked for when the tab is closed in between", async () => {
  await open()
  await wait(50)
  expect(button("Download 20")).toHaveFocus()
  fireEvent.click(button("Download 20"))
  await wait(1500)
  expect(frames()).toHaveLength(3)
  // On this page the others are on their way. The next one knows only of three.
  expect(askedOriginals("s")).toHaveLength(20)
  expect(JSON.parse(localStorage.getItem("Lossify.originals.v1.s")!)).toEqual(
    upTo(3).map(picture)
  )
  // Whoever signs in next gets nothing of it.
  forgetOriginals()
  await wait(14_500)
  expect(frames()).toHaveLength(3)
  expect(localStorage.getItem("Lossify.originals.v1.s")).toBeNull()
})

it("goes on downloading when the sheet is closed, and tidies up later", async () => {
  await open()
  fireEvent.click(button("Download 20"))
  await wait(3000)
  fireEvent.click(
    within(screen.getByRole("dialog")).getAllByRole("button", {
      name: "Close",
    })[0]
  )
  await wait(12_000)
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(frames()).toHaveLength(20)
  await wait(9 * 60_000 - 1000)
  expect(frames()).toHaveLength(20)
  await wait(2 * 60_000)
  expect(frames()).toHaveLength(0)
})

it("can do nothing in this app from its frames", async () => {
  await open()
  fireEvent.click(button("Download 20"))
  await wait(50)
  const [frame] = frames()
  expect(frame.getAttribute("sandbox")).toBe("allow-downloads")
  expect(frame.referrerPolicy).toBe("no-referrer")
  expect(frame.hidden).toBe(true)
  // The next test would wait behind these.
  await wait(14_500)
})

it("downloads a missing file by its name", async () => {
  await open({
    listsFolders: true,
    names: [
      { driveId: picture(1), name: "IMG_1.JPG" },
      { driveId: picture(2), name: "IMG_2.JPG" },
    ],
  })
  await press("Download 20")
  button("Get the names of all 45").focus()
  fireEvent.click(button("Get the names of all 45"))
  await wait(100)
  expect(button("Copy the names of all 2")).toHaveFocus()
  fireEvent.click(button("IMG_2.JPG"))
  await wait(50)
  expect(frames().map(idOf).at(-1)).toBe(picture(2))
  expect(button("Copy the names of all 2")).toBeVisible()
  await wait(1000)
})

it("says it when Google gives no names", async () => {
  await open({ listsFolders: true, names: null })
  fireEvent.click(button("Get the names of all 45"))
  await wait(100)
  expect(
    screen.getByText("Couldn't get the names from Google Drive.")
  ).toBeVisible()
})

it("does not speak of names where this server cannot know them", async () => {
  await open()
  await press("Download 20")
  expect(screen.queryByRole("button", { name: /names/ })).toBeNull()
  fireEvent.click(button("Download these 20 again"))
  await wait(50)
  expect(frames().map(idOf).at(-1)).toBe(picture(1))
  await wait(14_500)
})
