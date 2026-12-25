import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { CopyButton } from "@/components/shared/copy-button"
import { Toaster } from "@/components/ui/toast"
import { en } from "@/test/setup-texts"
import type { Send } from "@/texts/values"

const { reminder } = en.core.shared.send
const TEXT = "Hi An. Can you come? https://club.example/app"
const writeText = vi.fn()
const share = vi.fn()

/** A laptop has no finger to point with, and may still know navigator.share. */
function onDevice(kind: "phone" | "old phone" | "laptop") {
  vi.stubGlobal("matchMedia", (media: string) => ({
    media,
    matches: media === "(pointer: coarse)" && kind !== "laptop",
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    "navigator",
    Object.assign(Object.create(navigator), {
      clipboard: { writeText },
      ...(kind === "old phone" ? {} : { share }),
    })
  )
}
const onSent = vi.fn()
const show = (props: { what: Send; onSent?: () => void } | { label: string }) =>
  render(
    <>
      <CopyButton text={TEXT} {...props} />
      <Toaster />
    </>
  )
const press = (name: string) =>
  act(async () => screen.getByRole("button", { name }).click())

beforeEach(() => {
  writeText.mockResolvedValue(undefined)
  share.mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it("shares a message on a phone, and leaves the last word to the phone", async () => {
  onDevice("phone")
  show({ what: reminder })
  await press("Share a reminder")
  expect(share).toHaveBeenCalledWith({ text: TEXT })
  expect(writeText).not.toHaveBeenCalled()
  expect(screen.queryByText(/^Copied/)).toBeNull()
})

it("does nothing more when the share sheet is closed", async () => {
  onDevice("phone")
  share.mockRejectedValue(new DOMException("", "AbortError"))
  show({ what: reminder, onSent })
  await press("Share a reminder")
  expect(writeText).not.toHaveBeenCalled()
  expect(screen.queryByText(/^Copied/)).toBeNull()
  expect(onSent).not.toHaveBeenCalled()
})

it("copies when the phone refuses to share", async () => {
  onDevice("phone")
  share.mockRejectedValue(new DOMException("", "NotAllowedError"))
  show({ what: reminder, onSent })
  await press("Share a reminder")
  expect(writeText).toHaveBeenCalledWith(TEXT)
  expect(onSent).toHaveBeenCalledOnce()
  expect(
    await screen.findByText("Copied. Paste it into a message to send it.")
  ).toBeVisible()
})

it.each(["laptop", "old phone"] as const)(
  "copies a message on a %s",
  async (device) => {
    onDevice(device)
    show({ what: reminder })
    await press("Copy a reminder")
    expect(share).not.toHaveBeenCalled()
    expect(writeText).toHaveBeenCalledWith(TEXT)
  }
)

it("only ever copies a plain value", async () => {
  onDevice("phone")
  show({ label: "Copy link" })
  await press("Copy link")
  expect(share).not.toHaveBeenCalled()
  expect(await screen.findByText("Copied")).toBeVisible()
})

it("offers to try again when nothing worked", async () => {
  onDevice("laptop")
  writeText.mockRejectedValueOnce(new DOMException("", "NotAllowedError"))
  show({ what: reminder })
  await press("Copy a reminder")
  expect(await screen.findByText(/^Couldn't copy/)).toBeVisible()
  await press("Try again")
  expect(
    await screen.findByText("Copied. Paste it into a message to send it.")
  ).toBeVisible()
})
