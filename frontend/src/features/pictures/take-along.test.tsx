import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/toast"
import { TakeAlong } from "@/features/pictures/take-along"
import { fileLink, picture } from "@/pages/show/pictures/pictures.fixture"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const settle = () =>
  act(async () => new Promise((done) => setTimeout(done, 10)))
function open(
  type: "image" | "video" | "pdf" = "image",
  answer = new Response("x", { headers: { "content-type": "image/jpeg" } })
) {
  const fetched = vi.fn(async () => answer)
  vi.stubGlobal("fetch", fetched)
  render(
    <>
      <TakeAlong
        picture={{ driveId: picture(1), resourceKey: null, type }}
        name="tinh-ca-1"
        isHere
      />
      <Toaster />
    </>
  )
  return fetched
}
const onPhone = (share: (data: ShareData) => Promise<void>) => {
  vi.stubGlobal("matchMedia", (media: string) => ({
    media,
    matches: media === "(pointer: coarse)",
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal("navigator", { onLine: true, canShare: () => true, share })
}

describe("taking a picture along", () => {
  it("shares the file on a phone, fetched before the tap", async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {})
    onPhone(share)
    const fetched = open()
    await settle()
    expect(fetched).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole("button", { name: "Share this picture" }))
    // In the same moment: later a phone would refuse it.
    expect(share.mock.calls[0][0].files?.[0].name).toBe("tinh-ca-1.jpg")
    expect(fetched).toHaveBeenCalledOnce()
  })

  it("says nothing when somebody closes the window of the phone", async () => {
    onPhone(async () => {
      throw new DOMException("", "AbortError")
    })
    open()
    await settle()
    fireEvent.click(screen.getByRole("button", { name: "Share this picture" }))
    await settle()
    expect(screen.queryByText(/Couldn't share/)).toBeNull()
  })

  it("leads to Drive when it does not work", async () => {
    const window = vi.fn()
    vi.stubGlobal("open", window)
    open("image", new Response("", { status: 403 }))
    await settle()
    fireEvent.click(
      screen.getByRole("button", { name: "Download this picture" })
    )
    expect(
      await screen.findByText(/^Couldn't download this picture/)
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Open in Drive" }))
    expect(window).toHaveBeenCalledWith(
      fileLink(1),
      "_blank",
      "noopener,noreferrer"
    )
  })

  it.each([
    ["video", "Open the video in Drive"],
    ["pdf", "Open the file in Drive"],
  ] as const)("fetches nothing of a %s and links to it", (type, name) => {
    const fetched = open(type)
    expect(screen.getByRole("link", { name })).toHaveAttribute(
      "href",
      fileLink(1)
    )
    expect(fetched).not.toHaveBeenCalled()
  })
})
