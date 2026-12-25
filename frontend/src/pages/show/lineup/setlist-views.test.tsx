import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, expect, it } from "vitest"

import { BY_TAB } from "@/hooks/use-view-params"
import { SetlistViews } from "@/pages/show/lineup/setlist-views"

afterEach(cleanup)

it("keeps the keyboard on the switch, though each page has its own", async () => {
  const router = createMemoryRouter(
    ["", "/gear"].map((view) => ({
      path: `/app/shows/s/lineup${view}`,
      element: (
        <div key={view}>
          <SetlistViews spaceId="s" />
        </div>
      ),
    })),
    // As after a reload of a view that was opened with the switch.
    { initialEntries: [{ pathname: "/app/shows/s/lineup", state: BY_TAB }] }
  )
  render(<RouterProvider router={router} />)
  expect(document.body).toHaveFocus()
  const link = (name: string) => screen.getByRole("link", { name })
  for (const name of ["Gear", "Songs"]) {
    const pressed = link(name)
    pressed.focus()
    await act(async () => void fireEvent.click(pressed))
    expect(pressed).not.toBeInTheDocument()
    expect(link(name)).toHaveAttribute("aria-current", "page")
    expect(link(name)).toHaveFocus()
  }
})
