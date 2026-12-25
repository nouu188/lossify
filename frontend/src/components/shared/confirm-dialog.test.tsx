import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { isSecondClick } from "@/lib/second-click"

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const onConfirm = vi.fn()
const dialog = (open: boolean) => (
  <ConfirmDialog
    open={open}
    onOpenChange={() => undefined}
    title="Delete the club?"
    confirmLabel="Delete"
    typeToConfirm="Nhạc Trẻ"
    onConfirm={onConfirm}
  >
    <input type="checkbox" />
  </ConfirmDialog>
)
const type = (value: string) =>
  fireEvent.change(screen.getByRole("textbox"), { target: { value } })
const confirm = () =>
  fireEvent.click(screen.getByRole("button", { name: "Delete" }))

it("puts Cancel before the main button, in one row that only stacks without room", () => {
  render(dialog(true))
  const [cancel, main] = ["Cancel", "Delete"].map((name) =>
    screen.getByRole("button", { name })
  )
  expect(cancel.nextElementSibling).toBe(main)
  expect(main.parentElement).toHaveClass("dialog-buttons")
})

it("does not take the second half of a double click on what opened it", () => {
  onConfirm.mockClear()
  render(
    <>
      <button type="button" onClick={(event) => void isSecondClick(event)}>
        Open
      </button>
      <ConfirmDialog
        open
        onOpenChange={() => undefined}
        title="Remove Drums from 3 songs?"
        confirmLabel="Remove from 3 songs"
        onConfirm={onConfirm}
      />
    </>
  )
  const main = screen.getByRole("button", { name: "Remove from 3 songs" })
  fireEvent.click(screen.getByText("Open"), { detail: 1 })
  fireEvent.click(main, { detail: 2 })
  expect(onConfirm).not.toHaveBeenCalled()
  fireEvent.click(main, { detail: 1 })
  expect(onConfirm).toHaveBeenCalledOnce()
  onConfirm.mockClear()
})

describe("ConfirmDialog with a name to type", () => {
  it("waits for the name, and takes it from any keyboard", () => {
    render(dialog(true))
    type("Nhac Tre")
    confirm()
    expect(onConfirm).not.toHaveBeenCalled()
    type(" Nhạc Trẻ ".normalize("NFD"))
    confirm()
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it("starts in the field, so that a space in the name ticks nothing on the way", async () => {
    render(dialog(true))
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveFocus())
  })

  it("asks again the next time it opens", () => {
    const view = render(dialog(true))
    type("Nhạc Trẻ")
    view.rerender(dialog(false))
    view.rerender(dialog(true))
    expect(screen.getByRole("textbox")).toHaveValue("")
  })
})
