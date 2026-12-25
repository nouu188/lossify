import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { BottomNav } from "@/layouts/bottom-nav"
import { json, stubApi } from "@/test/api"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("keeps the assistant in the last place, as a button that says whether it is open", () => {
  stubApi(() => json({}, 401))
  const onAsk = vi.fn()
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/app"]}>
        <BottomNav asking={false} onAsk={onAsk} />
      </MemoryRouter>
    </Provider>
  )
  const last = screen.getAllByRole("listitem").at(-1)!
  const ask = screen.getByRole("button", { name: "Ask" })
  expect(last).toContainElement(ask)
  expect(ask).toHaveAttribute("aria-expanded", "false")
  expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
    "aria-current",
    "page"
  )
  fireEvent.click(ask)
  expect(onAsk).toHaveBeenCalledOnce()
})
