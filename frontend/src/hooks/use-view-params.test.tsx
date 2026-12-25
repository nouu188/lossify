import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createMemoryRouter, Link, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useOpenRow } from "@/hooks/use-open-row"
import { useViewParams, useViewText } from "@/hooks/use-view-params"
import { useCameFrom, useWayBack } from "@/hooks/use-way-back"

const PEOPLE = "/app/shows/1/people"

function People({ ids }: { ids: string[] | undefined }) {
  const { view, setView } = useViewParams()
  const search = useViewText("find")
  const row = useOpenRow("person", ids)
  return (
    <>
      <input
        aria-label="Search"
        value={search.text}
        onChange={(event) => search.setText(event.target.value)}
        onBlur={search.save}
      />
      <output>{view.group}</output>
      <button onClick={() => setView({ group: "Bass", find: "" })}>Bass</button>
      <button
        onClick={() => {
          setView({ group: "Rap" })
          setView({ only: "answer" })
        }}
      >
        Two in one tap
      </button>
      <ul>
        {["an", "ha"].map((id) => (
          <li key={id}>
            <button
              aria-expanded={row.open === id}
              onClick={(event) => row.toggle(id, event.currentTarget)}
            >
              {id}
            </button>
          </li>
        ))}
      </ul>
      <Link to={PEOPLE}>Tab</Link>
      <Link to="/app/shows/1/songs/9" state={useCameFrom()}>
        Song
      </Link>
    </>
  )
}
function Song() {
  return (
    <Link {...useWayBack("/app/shows/1", "/app/shows/1/lineup")}>Show</Link>
  )
}

function open(address: string, ids: string[] | undefined = ["an", "ha"]) {
  const router = createMemoryRouter(
    [
      { path: PEOPLE, element: <People ids={ids} /> },
      { path: "/app/shows/1/lineup", element: null },
      { path: "/app/shows/1/songs/:id", element: <Song /> },
    ],
    { initialEntries: [address] }
  )
  render(<RouterProvider router={router} />)
  return router
}
const press = (name: string) =>
  act(async () => {
    fireEvent.click(
      screen.queryByRole("button", { name }) ??
        screen.getByRole("link", { name })
    )
  })
const type = (value: string) =>
  fireEvent.change(screen.getByLabelText("Search"), { target: { value } })
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

const scrollBy = vi.fn()
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal("scrollBy", scrollBy)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  scrollBy.mockReset()
})

describe("useViewParams", () => {
  it("changes only the names it is given, and adds nothing to the history", async () => {
    const router = open(`${PEOPLE}?find=an&person=an&utm=1`)
    await press("Bass")
    expect(router.state.location.search).toBe("?person=an&utm=1&group=Bass")
    expect(router.state.historyAction).toBe("REPLACE")
    expect(screen.getByRole("status")).toHaveTextContent("Bass")
  })

  it("keeps both of two changes in the same tap", async () => {
    const router = open(PEOPLE)
    await press("Two in one tap")
    expect(router.state.location.search).toBe("?group=Rap&only=answer")
  })
})

describe("useViewText", () => {
  it("reaches the address when the typing stops", async () => {
    const router = open(PEOPLE)
    type("li")
    await wait(200)
    type("linh")
    await wait(200)
    expect(router.state.location.search).toBe("")
    await wait(100)
    expect(router.state.location.search).toBe("?find=linh")
    expect(screen.getByLabelText("Search")).toHaveValue("linh")
  })

  it("is saved when the field is left, together with what was pressed", async () => {
    const router = open(PEOPLE)
    type("linh")
    await act(async () => {
      fireEvent.blur(screen.getByLabelText("Search"))
      fireEvent.click(screen.getByRole("button", { name: "ha" }))
    })
    expect(router.state.location.search).toBe("?find=linh&person=ha")
  })

  it("follows the address", async () => {
    const router = open(`${PEOPLE}?find=linh`)
    await press("Tab")
    expect(screen.getByLabelText("Search")).toHaveValue("")
    await act(() => router.navigate(-1))
    expect(screen.getByLabelText("Search")).toHaveValue("linh")
  })
})

describe("useOpenRow", () => {
  const isOpen = (name: string) =>
    screen.getByRole("button", { name }).getAttribute("aria-expanded")

  it("opens one row at a time and closes it again", async () => {
    const router = open(`${PEOPLE}?person=an`)
    expect(isOpen("an")).toBe("true")
    await press("ha")
    expect([isOpen("an"), isOpen("ha")]).toEqual(["false", "true"])
    await press("ha")
    expect(router.state.location.search).toBe("")
  })

  it("keeps the pressed row where it is when a row above it closes", async () => {
    open(`${PEOPLE}?person=an`)
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockReturnValueOnce({ top: 500 } as DOMRect)
      .mockReturnValueOnce({ top: 180 } as DOMRect)
    await press("ha")
    expect(scrollBy).toHaveBeenLastCalledWith(0, -320)
  })

  it("drops a row that no longer exists, once that is known", async () => {
    const router = open(`${PEOPLE}?person=gone&find=an`)
    await wait(0)
    expect(router.state.location.search).toBe("?find=an")
    cleanup()
    const loading = createMemoryRouter(
      [{ path: PEOPLE, element: <People ids={undefined} /> }],
      { initialEntries: [`${PEOPLE}?person=gone`] }
    )
    render(<RouterProvider router={loading} />)
    await wait(0)
    expect(loading.state.location.search).toBe("?person=gone")
  })
})

describe("useWayBack", () => {
  it("leads to the view the song was opened from", async () => {
    const router = open(`${PEOPLE}?find=an&person=an`)
    const { key } = router.state.location
    await press("Song")
    expect(screen.getByRole("link", { name: "Show" })).toHaveAttribute(
      "href",
      `${PEOPLE}?find=an&person=an`
    )
    await press("Show")
    // The same entry of the history, not a new one: that is how the scroll position comes back.
    expect(router.state.location.key).toBe(key)
  })

  it("leads to the lineup after a link from outside the show", () => {
    open("/app/shows/1/songs/9")
    expect(screen.getByRole("link", { name: "Show" })).toHaveAttribute(
      "href",
      "/app/shows/1/lineup"
    )
  })
})
