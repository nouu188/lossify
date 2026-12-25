import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import type { NamePartsInput, PartNameDto } from "@/contracts/api"
import { openClub } from "@/pages/club/club.fixture"
import { json } from "@/test/api"
import { inVietnamese } from "@/test/languages"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const drums = { from: "Trống", to: "Drums", joins: false }
const vocal = { from: "Hát chính", to: "Vocals", joins: false }

/** The settings of a club, and what this browser asks its server to rename. `fails`: how many times it can't. */
function openSettings({
  names,
  fails = 0,
  saveList = () => Promise.resolve(),
}: {
  names: PartNameDto[]
  fails?: number
  saveList?: () => Promise<void>
}) {
  let left = names
  const parts = ["Hát chính", "Trống"]
  const asked: (NamePartsInput | "list")[] = []
  openClub("admin", "/app/club/settings", {
    "/workspaces/w/parts/names": async (request) => {
      if (request.method === "GET") return json(left)
      if (fails-- > 0) return json({ code: "internal" }, 500)
      const body = (await request.json()) as NamePartsInput
      asked.push(body)
      left = body.only ? names : []
      return json({
        undoable: names
          .filter((n) => !n.joins)
          .map(({ from, to }) => ({ from: to, to: from })),
        changed: true,
      })
    },
    "/workspaces/w": async (request) => {
      if (request.method === "PATCH") {
        await saveList()
        asked.push("list")
      }
      return json({
        id: "w",
        name: "Lossless",
        timezone: "Asia/Ho_Chi_Minh",
        parts,
        recentLocations: [],
        invite: null,
        showAdminsInvite: false,
        ask: null,
      })
    },
    "/ai": () =>
      json({
        configured: false,
        enabled: false,
        consentedAt: null,
        excluded: false,
      }),
  })
  return asked
}

it("gives the first parts the names of the reader's language, and takes it back", async () => {
  const asked = openSettings({ names: [vocal, drums] })
  const button = await screen.findByRole("button", {
    name: "Use English names",
  })
  expect(button).toHaveAccessibleDescription(
    "This changes the names for the whole club, on people and songs too: Hát chính becomes Vocals and Trống becomes Drums. Other names stay the same."
  )
  button.focus()
  fireEvent.click(button)
  expect(await screen.findByText("Now using English names")).toBeVisible()
  await waitFor(() => expect(button).not.toBeInTheDocument())
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Parts" })).toHaveFocus()
  )
  const undo = screen.getByRole("button", { name: "Undo" })
  undo.focus()
  fireEvent.click(undo)
  expect(
    await screen.findByRole("button", { name: "Use English names" })
  ).toBeVisible()
  expect(screen.getByRole("heading", { name: "Parts" })).toHaveFocus()
  expect(asked).toEqual([
    { language: "en" },
    {
      language: "vi",
      only: [
        { from: "Vocals", to: "Hát chính" },
        { from: "Drums", to: "Trống" },
      ],
    },
  ])
})

it("says before what cannot be undone, and then offers no Undo", async () => {
  openSettings({ names: [{ ...drums, joins: true }] })
  const button = await screen.findByRole("button", {
    name: "Use English names",
  })
  expect(button).toHaveAccessibleDescription(
    /Drums is already in use, so the two parts become one\. This can't be undone\.$/
  )
  fireEvent.click(button)
  expect(await screen.findByText("Now using English names")).toBeVisible()
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
})

it("is not there when every name is in the reader's language", async () => {
  openSettings({ names: [] })
  expect(await screen.findByText("Trống")).toBeVisible()
  expect(screen.queryByRole("button", { name: "Use English names" })).toBeNull()
})

it("waits for the list that is on its way, which still has the old names", async () => {
  let arrive = () => {}
  const asked = openSettings({
    names: [drums],
    saveList: () => new Promise((resolve) => (arrive = resolve)),
  })
  const button = await screen.findByRole("button", {
    name: "Use English names",
  })
  fireEvent.change(screen.getByRole("textbox", { name: "New part" }), {
    target: { value: "Sáo trúc" },
  })
  fireEvent.submit(screen.getByRole("textbox", { name: "New part" }))
  fireEvent.click(button)
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(asked).toEqual([])
  arrive()
  await waitFor(() => expect(asked).toEqual(["list", { language: "en" }]))
})

it("offers to try again when it fails", async () => {
  const asked = openSettings({ names: [drums], fails: 1 })
  fireEvent.click(
    await screen.findByRole("button", { name: "Use English names" })
  )
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }))
  expect(await screen.findByText("Now using English names")).toBeVisible()
  expect(asked).toEqual([{ language: "en" }])
})

it("offers a Vietnamese reader the Vietnamese names", async () => {
  await inVietnamese()
  const asked = openSettings({
    names: [
      { from: "Vocals", to: "Hát chính", joins: false },
      { from: "Drums", to: "Trống", joins: false },
    ],
  })
  const button = await screen.findByRole("button", {
    name: "Đổi sang tên tiếng Việt",
  })
  expect(button).toHaveAccessibleDescription(
    "Tên được đổi trong cả câu lạc bộ, kể cả ở thành viên và bài hát: Vocals thành Hát chính và Drums thành Trống. Những tên khác giữ nguyên."
  )
  fireEvent.click(button)
  expect(await screen.findByText("Đã đổi sang tên tiếng Việt")).toBeVisible()
  expect(asked).toEqual([{ language: "vi" }])
})
