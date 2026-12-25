import { createBrowserRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { isOtherShow, knowShow, toSetlist } from "@/app/show-routes"
import { store } from "@/app/store"
import { json, stubApi } from "@/test/api"

let router: ReturnType<typeof createBrowserRouter>
let answers: (() => void)[]
let requests: Request[]

const open = (path: string) => {
  window.history.pushState(null, "", path)
  router = createBrowserRouter([
    { path: "/app" },
    {
      id: "show",
      path: "/app/shows/:spaceId",
      loader: knowShow,
      shouldRevalidate: isOtherShow,
      children: [
        { index: true, loader: toSetlist },
        { path: "lineup" },
        { path: "people" },
      ],
    },
  ])
}
const isAt = (path: string) =>
  vi.waitFor(() => {
    expect(router.state.navigation.state).toBe("idle")
    expect(window.location.pathname).toBe(path)
  })

beforeEach(() => {
  answers = []
  store.dispatch(api.util.resetApiState())
  requests = stubApi(
    () =>
      new Promise((resolve) =>
        answers.push(() => resolve(json({ id: "s1", lineup: [] })))
      )
  )
})
afterEach(() => {
  router.dispose()
  vi.unstubAllGlobals()
})

describe("the address of a show", () => {
  it("leaves the page where the link was in the history", async () => {
    open("/app")
    const opened = router.navigate("/app/shows/s1")
    await vi.waitFor(() => expect(answers).toHaveLength(1))
    answers[0]()
    await opened
    await isAt("/app/shows/s1/lineup")
    await router.navigate(-1)
    await isAt("/app")
  })

  it("makes way for the setlist when it was opened by itself", async () => {
    open("/app")
    router.dispose()
    open("/app/shows/s1")
    const entries = window.history.length
    await isAt("/app/shows/s1/lineup")
    expect(window.history.length).toBe(entries)
    await router.navigate(-1)
    await isAt("/app")
  })
})

describe("a link to a show", () => {
  it("keeps the page until the show is known, then asks no more", async () => {
    open("/app")
    const opened = router.navigate("/app/shows/s1/lineup")
    await vi.waitFor(() => expect(answers).toHaveLength(1))
    expect(window.location.pathname).toBe("/app")
    answers[0]()
    await opened
    await isAt("/app/shows/s1/lineup")
    await router.navigate("/app/shows/s1/people")
    await router.navigate("/app/shows/s1/people?find=an")
    expect(requests).toHaveLength(1)
    expect(router.state.loaderData.show).toBe(false)
  })

  it("does not wait long, and says so to the page", async () => {
    open("/app")
    const before = performance.now()
    await router.navigate("/app/shows/s1/lineup")
    await isAt("/app/shows/s1/lineup")
    expect(performance.now() - before).toBeLessThan(900)
    expect(router.state.loaderData.show).toBe(true)
  })
})
