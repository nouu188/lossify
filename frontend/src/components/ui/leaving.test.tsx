import { render, screen } from "@testing-library/react"
import { StrictMode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { Leaving } from "@/components/ui/leaving"

const picture = () => document.querySelector<HTMLElement>("[data-leaving]")
let finish = () => {}

beforeEach(() => {
  // jsdom moves nothing.
  const finished = new Promise<void>((resolve) => (finish = resolve))
  Object.assign(Element.prototype, {
    animate: () => undefined,
    getAnimations: () => [{ finished }],
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(Element.prototype, "animate")
  Reflect.deleteProperty(Element.prototype, "getAnimations")
})

const Dialog = ({ state }: { state: object }) => (
  <div data-base-ui-portal="">
    <Leaving />
    <div role="dialog" id="dialog" {...state}>
      <input name="title" defaultValue="Hạ" />
    </div>
  </div>
)
const settled = () => new Promise((done) => setTimeout(done))

test("a dialog that is taken off the page goes like one that is closed", async () => {
  const { unmount } = render(
    <StrictMode>
      <Dialog state={{ "data-open": "" }} />
    </StrictMode>
  )
  await settled()
  expect(picture()).toBeNull()

  unmount()
  await settled()
  const popup = picture()?.querySelector("[role=dialog]")
  expect(popup).toHaveAttribute("data-ending-style")
  expect(popup).not.toHaveAttribute("data-open")
  // It can only be looked at.
  expect(picture()).toHaveAttribute("aria-hidden", "true")
  expect(document.getElementById("dialog")).toBeNull()
  expect(screen.queryByRole("dialog")).toBeNull()

  finish()
  await vi.waitFor(() => expect(picture()).toBeNull())
})

test("one that has closed already does not go twice", async () => {
  const { unmount } = render(
    <Dialog state={{ "data-closed": "", "data-ending-style": "" }} />
  )
  unmount()
  await settled()
  expect(picture()).toBeNull()
})

test("nothing moves for somebody who does not want it", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }))
  const { unmount } = render(<Dialog state={{ "data-open": "" }} />)
  unmount()
  await settled()
  expect(picture()).toBeNull()
})

test.each([
  ["is there at once", {}, true],
  ["comes slowly", { "data-starting-style": "" }, false],
])("says that the darkness %s", (_, state, isAtOnce) => {
  const { unmount } = render(
    <div data-base-ui-portal="">
      <Leaving />
      <div data-slot="dialog-overlay" data-testid="shade" {...state} />
    </div>
  )
  expect(screen.getByTestId("shade").hasAttribute("data-at-once")).toBe(
    isAtOnce
  )
  unmount()
})
