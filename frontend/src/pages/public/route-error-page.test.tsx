import { cleanup, render, screen } from "@testing-library/react"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import RouteErrorPage from "@/pages/public/route-error-page"

const openBroken = (message: string) =>
  render(
    <RouterProvider
      router={createMemoryRouter([
        {
          path: "/",
          errorElement: <RouteErrorPage />,
          loader: () => Promise.reject(new Error(message)),
          element: null,
        },
      ])}
    />
  )
const CODE_MISSING =
  "Failed to fetch dynamically imported module: /assets/me-page.js"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("RouteErrorPage", () => {
  it.each([
    CODE_MISSING,
    "error loading dynamically imported module: /assets/me-page.js",
    "Importing a module script failed.",
    "Unable to preload CSS for /assets/camera-page.css",
  ])(
    "says that a page needs a connection when the device is offline: %s",
    async (message) => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
      openBroken(message)
      expect(
        await screen.findByRole("heading", {
          name: "This page needs a connection",
        })
      ).toBeInTheDocument()
    }
  )

  it("offers a reload when the code is missing for another reason", async () => {
    openBroken(CODE_MISSING)
    expect(
      await screen.findByRole("heading", { name: "Couldn't load this page" })
    ).toBeInTheDocument()
  })

  it("does not blame the connection for a fault in the page", async () => {
    openBroken("x is not a function")
    expect(
      await screen.findByRole("heading", {
        name: "Something went wrong on this page",
      })
    ).toBeInTheDocument()
  })
})
