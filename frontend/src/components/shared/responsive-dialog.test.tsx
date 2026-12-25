import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { useState } from "react"
import { afterEach, expect, it, vi } from "vitest"

import { ResponsiveDialog } from "@/components/shared/responsive-dialog"

function Page() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Add section</button>
      {open && (
        <ResponsiveDialog
          open
          onOpenChange={setOpen}
          title="New section"
          footer={<button onClick={() => setOpen(false)}>Cancel</button>}
        >
          <input aria-label="Section name" autoFocus />
        </ResponsiveDialog>
      )}
    </>
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it.each([
  ["desktop", false],
  ["phone", true],
])(
  "gives the focus back to the button that opened it, past a field that takes it at once (%s)",
  async (_screen, isPhone) => {
    vi.stubGlobal("matchMedia", () => ({
      matches: isPhone,
      addEventListener() {},
      removeEventListener() {},
    }))
    render(<Page />)
    const opener = screen.getByRole("button", { name: "Add section" })
    opener.focus()
    fireEvent.click(opener)
    expect(await screen.findByLabelText("Section name")).toHaveFocus()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(opener).toHaveFocus())
  }
)

it("starts at the top when it goes on with something else", () => {
  const sheet = (step: string) => (
    <ResponsiveDialog
      open
      onOpenChange={() => {}}
      step={step}
      title="Add people"
      footer={null}
    >
      <p>{step}</p>
    </ResponsiveDialog>
  )
  const { rerender } = render(sheet("pick"))
  const scroller = screen.getByText("pick").parentElement!
  scroller.scrollTop = 65
  rerender(sheet("pick"))
  expect(scroller.scrollTop).toBe(65)
  rerender(sheet("added"))
  expect(scroller.scrollTop).toBe(0)
})
