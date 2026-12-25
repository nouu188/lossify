import { cleanup, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import SetlistPage from "@/pages/show/setlist/setlist-page"
import { json, stubApi } from "@/test/api"

afterEach(() => {
  cleanup()
  store.dispatch(api.util.resetApiState())
  vi.unstubAllGlobals()
})

it("has a way back that says the show, not its own title once more", async () => {
  stubApi((request) =>
    json(
      /\/(songs|members)$/.test(request.url)
        ? []
        : {
            id: "s",
            workspaceId: "w",
            name: "Tình Ca",
            venue: "",
            eventAt: "2027-01-13T12:30:00.000Z",
            cover: { ink: "jade", motif: "moon" },
            lineup: [],
          }
    )
  )
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/app/shows/s/setlist"]}>
        <Routes>
          <Route path="/app/shows/:spaceId/setlist" element={<SetlistPage />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )
  expect(await screen.findByRole("link", { name: "Tình Ca" })).toHaveAttribute(
    "href",
    "/app/shows/s/lineup"
  )
})
