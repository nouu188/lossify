import { act, cleanup, render, waitFor } from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { store } from "@/app/store"
import { workspaceSelected } from "@/features/app-state/app-state-slice"
import { json, stubApi } from "@/test/api"

function Show() {
  useSpaceRoute()
  return null
}

afterEach(() => {
  cleanup()
  act(() => {
    store.dispatch(api.util.resetApiState())
    store.dispatch(workspaceSelected(null))
  })
  vi.unstubAllGlobals()
})

it("takes the app along to the club of the show, once", async () => {
  stubApi(() => json({ id: "s", workspaceId: "w-b" }))
  store.dispatch(workspaceSelected("w-a"))
  const router = createMemoryRouter(
    [{ path: "/app/shows/:spaceId", element: <Show /> }],
    { initialEntries: ["/app/shows/s"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  const club = () => store.getState().appState.activeWorkspaceId
  await waitFor(() => expect(club()).toBe("w-b"))
  // They choose another club in the menu while the page is still open.
  act(() => void store.dispatch(workspaceSelected("w-a")))
  expect(club()).toBe("w-a")
})
