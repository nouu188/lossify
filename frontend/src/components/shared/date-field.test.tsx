import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { DateField } from "@/components/shared/date-field"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { enterDate } from "@/test/fields"
import { inVietnamese } from "@/test/languages"

/** A Thursday. */
const NOW = new Date("2026-12-24T05:00:00.000Z")

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function open(
  {
    value: first = "",
    ...props
  }: Partial<Parameters<typeof DateField>[0]> = {},
  onOpenChange?: () => void
) {
  const onChange = vi.fn()
  const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault())
  function Form() {
    const [value, setValue] = useState(first)
    const form = (
      <form onSubmit={onSubmit}>
        <label htmlFor="date">Date</label>
        <DateField
          id="date"
          {...props}
          value={value}
          onChange={(ymd) => {
            setValue(ymd)
            onChange(ymd)
          }}
        />
        <button type="button" onClick={() => setValue("2027-01-02")}>
          Best time
        </button>
      </form>
    )
    return onOpenChange ? (
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>{form}</DialogContent>
      </Dialog>
    ) : (
      form
    )
  }
  const router = createMemoryRouter(
    [
      { path: "/", element: "Before" },
      { path: "/form", element: <Form /> },
    ],
    { initialEntries: ["/", "/form"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  return {
    onChange,
    onSubmit,
    router,
    field: screen.getByLabelText<HTMLInputElement>("Date"),
  }
}
const plain = (text: string) => text.replaceAll("\u00a0", " ")
const day = (name: string | RegExp) => screen.getByRole("gridcell", { name })
const focused = () =>
  plain(document.activeElement?.getAttribute("aria-label") ?? "")
const key = (name: string, shiftKey = false) =>
  fireEvent.keyDown(document.activeElement!, { key: name, shiftKey })

it("shows the day as the app writes it, in the language of the reader", () => {
  const { field } = open({ value: "2026-12-26" })
  expect(plain(field.value)).toBe("Sat 26 Dec 2026")
  expect(field).toHaveAccessibleDescription(/26\sDec\s2026/)
  inVietnamese()
  expect(plain(field.value)).toBe("T7 26/12/2026")
})

it("opens the month on a press, with the caret still in the field", async () => {
  const { field, onChange } = open({ value: "2026-12-26" })
  fireEvent.mouseDown(field)
  expect(await screen.findByRole("grid")).toHaveAccessibleName("Dec 2026")
  expect(field).toHaveFocus()
  expect(screen.getAllByRole("columnheader")[0]).toHaveTextContent("Mo")
  expect(day(/26\sDec/)).toHaveAttribute("aria-selected", "true")
  expect(day(/24\sDec/)).toHaveAttribute("aria-current", "date")
  fireEvent.click(day(/28\sDec/))
  expect(onChange).toHaveBeenCalledExactlyOnceWith("2026-12-28")
  expect(screen.queryByRole("grid")).toBeNull()
})

it("follows what is typed, and takes it with Enter without sending the form", async () => {
  const { field, onChange, onSubmit } = open()
  fireEvent.mouseDown(field)
  await screen.findByRole("grid")
  fireEvent.change(field, { target: { value: "2/1" } })
  expect(screen.getByRole("grid")).toHaveAccessibleName("Jan 2027")
  expect(onChange).not.toHaveBeenCalled()
  // False: the browser would send the form with this key.
  expect(fireEvent.keyDown(field, { key: "Enter" })).toBe(false)
  expect(onChange).toHaveBeenCalledExactlyOnceWith("2027-01-02")
  expect(plain(field.value)).toBe("Sat 2 Jan 2027")
  expect(fireEvent.keyDown(field, { key: "Enter" })).toBe(true)
  expect(onSubmit).not.toHaveBeenCalled()
})

it("keeps a text that is no day, and says so instead of what the form says", () => {
  const { field, onChange } = open({
    value: "2026-12-26",
    error: "Choose a date",
  })
  enterDate(field, "soon")
  expect(field.value).toBe("soon")
  expect(field).toBeInvalid()
  expect(field).toHaveAccessibleDescription(/^That isn't a date\./)
  expect(screen.queryByText("Choose a date")).toBeNull()
  // The form must not go on with the day before.
  expect(onChange).toHaveBeenLastCalledWith("")
  // A day that is chosen elsewhere takes its place.
  fireEvent.click(screen.getByText("Best time"))
  expect(plain(field.value)).toBe("Sat 2 Jan 2027")
  expect(screen.queryByText(/^That isn't a date/)).toBeNull()
})

it("says which day a month doesn't have", () => {
  const { field } = open()
  enterDate(field, "31/2")
  expect(field.value).toBe("31/2")
  expect(plain(screen.getByRole("alert").textContent)).toBe(
    "There's no 31 Feb."
  )
  inVietnamese()
  expect(plain(screen.getByRole("alert").textContent)).toBe(
    "Tháng 2 không có ngày 31."
  )
})

it("starts a new date with the first key behind a whole one", () => {
  const { field } = open({ value: "2026-12-26" })
  const isAllSelected = () =>
    field.selectionEnd! - field.selectionStart! === field.value.length
  act(() => field.focus())
  field.setSelectionRange(field.value.length, field.value.length)
  key("2")
  expect(isAllSelected()).toBe(true)
  // In the middle somebody repairs the date that is there.
  field.setSelectionRange(5, 5)
  key("2")
  expect(isAllSelected()).toBe(false)
})

it("can be emptied", () => {
  const { field, onChange } = open({ value: "2026-12-26" })
  enterDate(field, " ")
  expect(onChange).toHaveBeenCalledExactlyOnceWith("")
  expect(field).toBeValid()
})

it("goes through the days with the keys of a calendar", async () => {
  const { field, onChange } = open({ value: "2026-12-26" })
  act(() => field.focus())
  key("ArrowDown")
  await vi.waitFor(() => expect(focused()).toBe("Sat 26 Dec 2026"))
  for (const [name, there, shift] of [
    ["ArrowRight", "Sun 27 Dec 2026"],
    ["ArrowDown", "Sun 3 Jan 2027"],
    ["Home", "Mon 28 Dec 2026"],
    ["End", "Sun 3 Jan 2027"],
    ["PageDown", "Wed 3 Feb 2027"],
    ["PageUp", "Sun 3 Jan 2027"],
    ["PageUp", "Sat 3 Jan 2026", true],
    ["ArrowUp", "Sat 27 Dec 2025"],
  ] as const) {
    key(name, shift)
    expect(focused()).toBe(there)
  }
  fireEvent.click(document.activeElement!)
  expect(onChange).toHaveBeenCalledExactlyOnceWith("2025-12-27")
  await vi.waitFor(() => expect(field).toHaveFocus())
})

it("finds the way back to today", async () => {
  const { field } = open({ value: "2027-03-01" })
  fireEvent.mouseDown(field)
  await screen.findByRole("grid")
  fireEvent.click(screen.getByRole("button", { name: "Today" }))
  expect(screen.getByRole("grid")).toHaveAccessibleName("Dec 2026")
  fireEvent.click(screen.getByRole("button", { name: "Previous month" }))
  expect(screen.getByRole("grid")).toHaveAccessibleName("Nov 2026")
})

it("gets to a day that is far away through the months of its year", async () => {
  const { field, onChange } = open({ value: "2026-12-26" })
  act(() => field.focus())
  key("ArrowDown")
  await vi.waitFor(() => expect(focused()).toBe("Sat 26 Dec 2026"))
  const month = screen.getByRole("button", { name: "Dec 2026, choose a month" })
  act(() => month.focus())
  fireEvent.click(month)
  expect(focused()).toBe("Dec 2026")
  fireEvent.click(screen.getByRole("button", { name: "Next year" }))
  key("ArrowUp")
  key("ArrowLeft")
  expect(focused()).toBe("Aug 2027")
  fireEvent.click(document.activeElement!)
  expect(focused()).toBe("Thu 26 Aug 2027")
  fireEvent.click(document.activeElement!)
  expect(onChange).toHaveBeenCalledExactlyOnceWith("2027-08-26")
})

it("says what a day has already", async () => {
  const { field } = open({
    marks: new Map([["2026-12-28", { said: "Mon 28 Dec, 1 rehearsal" }]]),
    legend: <li>Rehearsal</li>,
  })
  fireEvent.mouseDown(field)
  await screen.findByRole("grid")
  expect(day("Mon 28 Dec, 1 rehearsal")).toBeVisible()
  expect(screen.getByText("Rehearsal")).toBeVisible()
})

it("gives a finger the calendar and never the keyboard as well", async () => {
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media === "(pointer: coarse)",
    addEventListener() {},
    removeEventListener() {},
  }))
  const { field } = open({ value: "2026-12-26" })
  expect(field).toHaveAttribute("inputmode", "none")
  fireEvent.mouseDown(field)
  await vi.waitFor(() => expect(focused()).toBe("Sat 26 Dec 2026"))
  // The same tap goes on to its click.
  fireEvent.click(field)
  expect(screen.getByRole("grid")).toBeVisible()
})

it("closes only the calendar with Escape and with Back", async () => {
  const onOpenChange = vi.fn()
  const { field, router } = open({}, onOpenChange)
  fireEvent.mouseDown(field)
  await screen.findByRole("grid")
  fireEvent.keyDown(field, { key: "Escape" })
  expect(screen.queryByRole("grid")).toBeNull()
  expect(onOpenChange).not.toHaveBeenCalled()
  fireEvent.mouseDown(field)
  await screen.findByRole("grid")
  await act(() => router.navigate(-1))
  expect(screen.queryByRole("grid")).toBeNull()
  expect(router.state.location.pathname).toBe("/form")
})
