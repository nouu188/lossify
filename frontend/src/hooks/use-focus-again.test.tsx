import { act, cleanup, render, screen } from "@testing-library/react"
import {
  createMemoryRouter,
  Link,
  Outlet,
  RouterProvider,
} from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { useFocusAgain } from "@/hooks/use-focus-again"
import { SignedIn } from "@/layouts/signed-in"

function Leaves({ name }: { name: string }) {
  const { button, onLeave } = useFocusAgain(name)
  return (
    <Link
      ref={button as never}
      to="/full"
      onClick={onLeave}
    >{`Open ${name}`}</Link>
  )
}
const open = () => {
  const router = createMemoryRouter(
    [
      {
        element: <SignedIn />,
        children: [
          {
            // The shell goes with the full screen, as in the app.
            element: (
              <main id="main" tabIndex={-1}>
                <Outlet />
              </main>
            ),
            children: [
              {
                path: "/",
                element: (
                  <>
                    <Leaves name="camera" />
                    <Leaves name="sort" />
                  </>
                ),
              },
            ],
          },
          { path: "/full", element: <p>Full</p> },
        ],
      },
    ],
    { initialEntries: ["/"] }
  )
  render(<RouterProvider router={router} />)
  return router
}
const scrolls = vi.fn()
beforeEach(() => vi.stubGlobal("scrollTo", scrolls))
afterEach(() => {
  cleanup()
  scrolls.mockReset()
  vi.unstubAllGlobals()
})
const link = (name: string) => screen.getByRole("link", { name })

it("goes on from the button that opened the page on the whole screen", async () => {
  const router = open()
  act(() => link("Open sort").click())
  expect(await screen.findByText("Full")).toBeVisible()
  await act(() => router.navigate(-1))
  expect(link("Open sort")).toHaveFocus()
})

it("does so only on the way back, and only once", async () => {
  const router = open()
  act(() => link("Open sort").click())
  await screen.findByText("Full")
  await act(() => router.navigate("/"))
  expect(link("Open sort")).not.toHaveFocus()
  await act(() => router.navigate(-2))
  expect(link("Open sort")).toHaveFocus()
  act(() => link("Open sort").blur())
  await act(() => router.navigate(2))
  await act(() => router.navigate(-2))
  expect(link("Open sort")).not.toHaveFocus()
})

it("puts the page back to its place, though the shell was away", async () => {
  const router = open()
  vi.stubGlobal("scrollY", 640)
  act(() => link("Open camera").click())
  await screen.findByText("Full")
  vi.stubGlobal("scrollY", 0)
  await act(() => router.navigate(-1))
  expect(scrolls).toHaveBeenLastCalledWith(0, 640)
})
