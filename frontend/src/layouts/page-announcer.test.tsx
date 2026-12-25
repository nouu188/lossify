import { act, cleanup, render, screen } from "@testing-library/react"
import {
  createMemoryRouter,
  Link,
  Outlet,
  RouterProvider,
} from "react-router-dom"
import { afterEach, describe, expect, it } from "vitest"

import { PageAnnouncer } from "@/layouts/page-announcer"

function Shell() {
  return (
    <>
      <Link to="/song">Next song</Link>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <PageAnnouncer />
    </>
  )
}

const open = () => {
  document.title = "Shows · Lossify"
  const router = createMemoryRouter(
    [
      {
        element: <Shell />,
        children: [
          { path: "/shows", element: <button>Open song</button> },
          { path: "/song", element: <p>Tình Cờ</p> },
        ],
      },
    ],
    { initialEntries: ["/shows"] }
  )
  render(<RouterProvider router={router} />)
  return router
}

afterEach(cleanup)

describe("PageAnnouncer", () => {
  it("says nothing on the first page, then the title of the next one", async () => {
    const router = open()
    expect(screen.getByRole("status")).toBeEmptyDOMElement()
    // The song's name is not known yet.
    document.title = "Lossify"
    await act(() => router.navigate("/song"))
    expect(screen.getByRole("status")).toBeEmptyDOMElement()
    document.title = "Tình Cờ · Lossify"
    expect(await screen.findByText("Tình Cờ · Lossify")).toBe(
      screen.getByRole("status")
    )
  })

  it("moves the focus to the new page only when the focused control is gone", async () => {
    const router = open()
    screen.getByRole("button", { name: "Open song" }).focus()
    await act(() => router.navigate("/song"))
    expect(screen.getByRole("main")).toHaveFocus()

    screen.getByRole("link", { name: "Next song" }).focus()
    await act(() => router.navigate("/shows"))
    expect(screen.getByRole("link", { name: "Next song" })).toHaveFocus()
  })
})
