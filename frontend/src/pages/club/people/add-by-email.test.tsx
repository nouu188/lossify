import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type { AddMembersResultDto } from "@/contracts/api"
import { AddByEmail } from "@/pages/club/people/add-by-email"
import { json, stubApi } from "@/test/api"

const NOTHING_NEW: AddMembersResultDto = {
  added: [],
  skipped: [
    { email: "an@x.org", reason: "already-member" },
    { email: "linh@x.org", reason: "already-invited" },
  ],
}

function open() {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  stubApi(() => json(NOTHING_NEW, 201))
  render(
    <Provider store={store}>
      <AddByEmail wid="w" />
      <Toaster />
    </Provider>
  )
  const field = screen.getByRole("textbox")
  return {
    field,
    type: (value: string) => fireEvent.change(field, { target: { value } }),
    add: () => fireEvent.click(screen.getByRole("button")),
  }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
  window.localStorage.clear()
})

const WRONG = "not-an-email isn't an email address. Check the spelling."

it("says once what is wrong, and not while somebody is still typing", () => {
  const { field, type, add } = open()
  add()
  expect(screen.getByText("Enter at least one email address.")).toBeVisible()
  type("not-an-email")
  expect(screen.queryByText(/email address\./)).toBeNull()
  add()
  expect(screen.getByText(WRONG)).toBeVisible()
  expect(screen.queryByText("Enter at least one email address.")).toBeNull()
  expect(field).toHaveFocus()
  type("not-an-email, an@x.org")
  expect(screen.getByText(WRONG)).toBeVisible()
})

it("says what happened to the others in front of what still needs a fix, with no message over the field", async () => {
  const { field, type, add } = open()
  type("an@x.org not-an-email linh@x.org")
  add()
  expect(
    await screen.findByText(
      `No new email addresses. Already in the club: an@x.org. Already invited: linh@x.org. ${WRONG}`
    )
  ).toBeVisible()
  expect(field).toHaveValue("not-an-email")
  expect(screen.queryByText("No new email addresses")).toBeNull()
})

it("names the people who are there already, and tells members from invitations", async () => {
  const { type, add } = open()
  type("an@x.org linh@x.org")
  add()
  expect(await screen.findByText("No new email addresses")).toBeVisible()
  expect(
    screen.getByText(
      "Already in the club: an@x.org. Already invited: linh@x.org."
    )
  ).toBeVisible()
})
