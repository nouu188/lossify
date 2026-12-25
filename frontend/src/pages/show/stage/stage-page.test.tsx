import { act, cleanup, render, waitFor } from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { workspaceSelected } from "@/features/app-state/app-state-slice"
import StagePage from "@/pages/show/stage/stage-page"
import { json, stubApi } from "@/test/api"

afterEach(() => {
  cleanup()
  act(() => {
    store.dispatch(api.util.resetApiState())
    store.dispatch(workspaceSelected(null))
  })
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

it("listens to the club of its show, also when another club was open last", async () => {
  const streams: string[] = []
  vi.stubGlobal(
    "EventSource",
    class {
      constructor(url: string) {
        streams.push(url)
      }
      addEventListener() {}
      close() {}
    }
  )
  stubApi((request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/me")
      return json({
        user: { id: "u" },
        memberships: [
          { workspaceId: "w-a", memberId: "me-a" },
          { workspaceId: "w-b", memberId: "me-b" },
        ],
      })
    if (pathname === "/api/spaces/s")
      return json({ id: "s", workspaceId: "w-b", name: "Tình Ca", lineup: [] })
    return json([])
  })
  store.dispatch(workspaceSelected("w-a"))
  const router = createMemoryRouter(
    [{ path: "/app/shows/:spaceId/stage", element: <StagePage /> }],
    { initialEntries: ["/app/shows/s/stage"] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  await waitFor(() => expect(streams.at(-1)).toContain("workspaceId=w-b"))
})
