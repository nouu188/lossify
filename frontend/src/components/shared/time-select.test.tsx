import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createRef, useState } from "react"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { TimeSelect } from "@/components/shared/time-select"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { press, typeTime } from "@/test/fields"

afterEach(cleanup)

function open(
  props: Partial<Parameters<typeof TimeSelect>[0]> = {},
  onOpenChange?: () => void
) {
  const onChange = vi.fn()
  function Field() {
    const [value, setValue] = useState(props.value ?? "19:00")
    const field = (
      <TimeSelect
        aria-label="Start"
        {...props}
        value={value}
        onChange={(hm) => {
          setValue(hm)
          onChange(hm)
        }}
      />
    )
    return onOpenChange ? (
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>{field}</DialogContent>
      </Dialog>
    ) : (
      field
    )
  }
  const router = createMemoryRouter(
    [
      { path: "/", element: "Before" },
      { path: "/form", element: <Field /> },
    ],
    { initialEntries: ["/", "/form"] }
  )
  render(<RouterProvider router={router} />)
  return { onChange, router, field: screen.getByLabelText("Start") }
}
const times = async () =>
  (await screen.findAllByRole("option")).map((o) =>
    o.textContent.replaceAll("\u00a0", " ").trim()
  )
const focused = () => document.activeElement?.getAttribute("data-time")
const key = (name: string) =>
  fireEvent.keyDown(document.activeElement!, { key: name })

it("offers every half hour of the day, with the chosen one marked", async () => {
  const { field, onChange } = open()
  fireEvent.click(field)
  expect(await times()).toHaveLength(48)
  expect(screen.getByRole("option", { selected: true })).toHaveTextContent(
    "19:00"
  )
  press(screen.getByRole("option", { name: "20:30" }))
  expect(onChange).toHaveBeenCalledExactlyOnceWith("20:30")
})

it("offers as an end only what comes later and is not too long, with its length", async () => {
  const { field } = open({ value: "21:00", end: { of: "19:00", maxHours: 3 } })
  fireEvent.click(field)
  expect(await times()).toEqual([
    "19:30 30 min",
    "20:00 1 h",
    "20:30 1 h 30 min",
    "21:00 2 h",
    "21:30 2 h 30 min",
    "22:00 3 h",
  ])
})

it("ends at midnight, and still shows an end that is not possible", async () => {
  const { field } = open({ value: "01:00", end: { of: "23:00", maxHours: 12 } })
  expect(field).toHaveTextContent("01:00")
  fireEvent.click(field)
  expect(await times()).toEqual(["23:30 30 min", "24:00 1 h"])
})

it("takes a typed time while it is closed", () => {
  const { field, onChange } = open()
  // The first figure alone says nothing yet.
  typeTime(field, "2")
  expect(onChange).not.toHaveBeenCalled()
  typeTime(field, "030")
  expect(field).toHaveTextContent("20:30")
  typeTime(field, "8:30")
  expect(field).toHaveTextContent("08:30")
  expect(screen.queryByRole("listbox")).toBeNull()
})

it("goes to a typed time in the list, and takes it with Tab", async () => {
  const { field, onChange } = open()
  fireEvent.click(field)
  await vi.waitFor(() => expect(focused()).toBe("19:00"))
  for (const figure of "2130") key(figure)
  expect(focused()).toBe("21:30")
  expect(onChange).not.toHaveBeenCalled()
  key("PageUp")
  expect(focused()).toBe("18:00")
  key("PageDown")
  key("PageDown")
  expect(focused()).toBe("23:30")
  key("Tab")
  expect(onChange).toHaveBeenCalledExactlyOnceWith("23:30")
})

it("follows a correction with Backspace, and never goes to a time far from the typed one", () => {
  const { field, onChange } = open({ times: ["18:00", "19:15", "19:30"] })
  for (const name of ["1", "8", "Backspace", "Backspace", "1", "9", "3", "0"])
    fireEvent.keyDown(field, { key: name })
  expect(field).toHaveTextContent("19:30")
  onChange.mockClear()
  for (const name of "xx") fireEvent.keyDown(field, { key: name })
  typeTime(field, "23")
  expect(onChange).not.toHaveBeenCalled()
})

it("goes back to the field with Shift and Tab as well, and says what it lists", async () => {
  // As a form gives one along.
  const ref = createRef<HTMLButtonElement>()
  const { field, onChange } = open({ ref })
  expect(ref.current).toBe(field)
  act(() => field.focus())
  fireEvent.click(field)
  await vi.waitFor(() => expect(focused()).toBe("19:00"))
  expect(screen.getByRole("listbox")).toHaveAccessibleName("Choose a time")
  key("ArrowDown")
  fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey: true })
  expect(onChange).toHaveBeenCalledExactlyOnceWith("19:30")
  await vi.waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
  expect(field).toHaveFocus()
})

it("asks in the field, and names the time that stays open in the list", async () => {
  const { field } = open({
    value: "",
    times: ["19:00"],
    emptyLabel: "No time yet",
    placeholder: "When?",
  })
  expect(field).toHaveTextContent("When?")
  fireEvent.click(field)
  expect(await times()).toEqual(["No time yet", "19:00"])
})

it("closes only the list with Back", async () => {
  const { field, router } = open()
  fireEvent.click(field)
  await times()
  await act(() => router.navigate(-1))
  expect(router.state.location.pathname).toBe("/form")
  expect(screen.queryByRole("listbox")).toBeNull()
  await act(() => router.navigate(-1))
  expect(router.state.location.pathname).toBe("/")
})

it("closes only the list with a press beside the form around it", async () => {
  const onOpenChange = vi.fn()
  const { field } = open({}, onOpenChange)
  const beside = () => {
    const backdrop = document.querySelector("[data-slot=dialog-overlay]")!
    fireEvent.pointerDown(backdrop, { pointerType: "mouse" })
    fireEvent.mouseDown(backdrop)
    fireEvent.click(backdrop, { detail: 1 })
  }
  fireEvent.click(field)
  await times()
  beside()
  await vi.waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
  expect(onOpenChange).not.toHaveBeenCalled()
  beside()
  expect(onOpenChange).toHaveBeenCalledOnce()
})
