import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import type {
  PortionPictureDto,
  SaveSortInput,
  SortNextDto,
} from "@/contracts/api"
import { onlineChanged } from "@/features/app-state/app-state-slice"
import { files, upTo } from "@/pages/show/pictures/pictures.fixture"
import SortPage from "@/pages/show/pictures/sort/sort-page"
import { json, stubApi } from "@/test/api"

// jsdom scrolls nothing.
Element.prototype.scrollTo ??= () => {}

type Answer = SortNextDto | { status: number; reason?: string }

const pictures = (from: number, count: number): PortionPictureDto[] =>
  files(...upTo(count).map((n) => from + n - 1)).map((file, at) => ({
    ...file,
    at,
    answer: null,
  }))
const about = {
  showName: "Tình Ca",
  inShow: true,
  hint: "",
  pictures: 300,
  left: 200,
}
const portion = (id: string, from = 1, count = 4): SortNextDto => ({
  ...about,
  state: "portion",
  id,
  portion: pictures(from, count),
})
const is = (
  state: "done" | "busy" | "closed" | "stopped",
  more: Partial<typeof about> = {}
) => ({ ...about, ...more, state }) as SortNextDto

/** What the server says is left after the next answers. */
const saved = { left: 200 }
const SORT = "/app/shows/s/pictures/sort"
/** Where people come from. null: they opened the address of the page itself. */
let cameFrom: string | null = null
function open(...answers: Answer[]) {
  const sent: { url: string; body: unknown }[] = []
  saved.left = 200
  stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    const body = (await request.json()) as SaveSortInput
    sent.push({ url: pathname, body })
    if (!pathname.endsWith("/next")) {
      saved.left -= body.answers.length
      return json({ left: saved.left, isYours: true })
    }
    const answer = answers.length > 1 ? answers.shift()! : answers[0]
    return "status" in answer
      ? json({ ...answer, code: "x", title: "x" }, answer.status)
      : json(answer)
  })
  const router = createMemoryRouter(
    [
      { path: "/app/shows/:spaceId/pictures/sort", element: <SortPage /> },
      { path: "/app/shows/:spaceId/pictures", element: <p>The tab</p> },
      { path: "/app/shows", element: <p>All shows</p> },
      { path: "/start", element: <p>Before all that</p> },
      { path: "/app", element: <p>Home</p> },
    ],
    {
      initialEntries: cameFrom
        ? ["/start", cameFrom, { pathname: SORT, state: { from: cameFrom } }]
        : ["/start", SORT],
    }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  return {
    router,
    sent,
    asks: () =>
      sent.filter(({ url }) => url.endsWith("/next")).map(({ body }) => body),
    answers: () =>
      sent
        .filter(({ url }) => !url.endsWith("/next"))
        .flatMap(({ body }) => (body as SaveSortInput).answers),
  }
}

const frame = () =>
  new Promise<void>((done) => requestAnimationFrame(() => done()))
const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
    for (let i = 0; i < 4; i++) await frame()
  })
const images = () => [
  ...document.querySelectorAll<HTMLImageElement>("main img"),
]
/** The one that people see. */
const shown = () =>
  /picture-in-drive-(\d+)=/.exec(
    images().find((img) => img.alt !== "")?.src ?? ""
  )?.[1]
/** Whatever was asked for arrives, but the buttons still wait. */
const load = async () => {
  for (const img of images()) fireEvent.load(img)
  // The first for the picture, the second for the frame after it was painted.
  await wait(0)
  await wait(0)
}
const settle = async () => {
  await load()
  await wait(250)
}
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const isOff = (name: string) =>
  button(name).getAttribute("aria-disabled") === "true"
const press = async (name: string) => {
  fireEvent.click(button(name))
  await wait(0)
}
const go = async (...names: string[]) => {
  for (const name of names) {
    await settle()
    await press(name)
  }
}

beforeEach(() => {
  cameFrom = null
  vi.useFakeTimers({
    shouldAdvanceTime: true,
    // Not the intervals: jsdom makes its frames with one.
    toFake: ["Date", "setTimeout", "clearTimeout"],
  })
  store.dispatch(api.util.resetApiState())
  localStorage.clear()
  vi.stubGlobal("matchMedia", (media: string) => ({
    media,
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => {
  cleanup()
  act(() => {
    store.dispatch(onlineChanged(true))
  })
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("one picture after the other", () => {
  it("waits with its buttons until somebody can have seen the picture", async () => {
    open(portion("a"))
    await wait(0)
    expect(shown()).toBe("1")
    expect(isOff("Skip")).toBe(true)
    await load()
    await wait(80)
    expect(isOff("Skip")).toBe(true)
    await press("Skip")
    expect(shown()).toBe("1")
    await wait(200)
    expect(isOff("Skip")).toBe(false)
    expect(isOff("Choose")).toBe(false)
    await press("Skip")
    expect(shown()).toBe("2")
  })

  it("loads the next ones only after the one on the screen", async () => {
    open(portion("a", 1, 6))
    await wait(0)
    expect(images()).toHaveLength(1)
    await load()
    expect(images()).toHaveLength(4)
  })

  it("goes on with every answer and tells the server", async () => {
    const { answers } = open(portion("a"))
    await wait(0)
    expect(screen.getByText("4 left")).toBeVisible()
    await go("Skip", "Choose")
    expect(screen.getByText("2 left")).toBeVisible()
    await wait(5000)
    expect(answers()).toEqual([
      { at: 0, answer: "skip" },
      { at: 1, answer: "choose" },
    ])
  })

  it("keeps the focus on the pressed button and says what happened", async () => {
    open(portion("a"))
    await wait(0)
    await settle()
    const choose = button("Choose")
    choose.focus()
    await press("Choose")
    await wait(300)
    expect(document.activeElement).toBe(choose)
    expect(document.contains(choose)).toBe(true)
    expect(screen.getByText("Chosen. 3 left.")).toBeInTheDocument()
  })

  it("takes the keys by their place, also with a Vietnamese keyboard", async () => {
    open(portion("a"))
    await wait(0)
    await settle()
    const key = async (code: string, more = {}) => {
      fireEvent.keyDown(window, { code, key: "đ", ...more })
      await wait(0)
    }
    await key("KeyC", { ctrlKey: true })
    await key("KeyC", { repeat: true })
    expect(shown()).toBe("1")
    await key("KeyC")
    expect(shown()).toBe("2")
    // The picture is not there yet.
    await key("KeyX")
    expect(shown()).toBe("2")
    await settle()
    await key("KeyX")
    expect(shown()).toBe("3")
    await key("KeyZ")
    expect(shown()).toBe("2")
  })

  it("goes back to a picture and shows what was said about it", async () => {
    const { answers } = open(portion("a"))
    await wait(0)
    expect(isOff("Back to the last picture")).toBe(true)
    await go("Choose", "Skip")
    await press("Back to the last picture")
    await press("Back to the last picture")
    expect(shown()).toBe("1")
    expect(isOff("Back to the last picture")).toBe(true)
    expect(button("Choose")).toHaveAttribute("aria-pressed", "true")
    expect(button("Skip")).toHaveAttribute("aria-pressed", "false")
    expect(screen.getByText(/^You chose this picture/)).toBeVisible()
    await go("Skip")
    // On to the first one that is still open.
    expect(shown()).toBe("3")
    expect(button("Choose")).not.toHaveAttribute("aria-pressed")
    await wait(5000)
    expect(answers().at(-1)).toEqual({ at: 1, answer: "skip" })
    expect(answers()).toContainEqual({ at: 0, answer: "skip" })
  })

  it("says once that a skipped picture is not deleted", async () => {
    open(portion("a"))
    await wait(0)
    const still = () => screen.queryByText(/still in Drive/)
    await go("Choose")
    expect(still()).toBeNull()
    await go("Skip")
    expect(still()).toBeVisible()
    await go("Choose")
    expect(still()).toBeNull()
    await go("Skip")
    expect(still()).toBeNull()
  })
})

describe("pictures that do not load", () => {
  const fail = async () => {
    const img = images().find(({ alt }) => alt !== "")!
    fireEvent.error(img)
    await wait(2100)
    fireEvent.error(images().find(({ alt }) => alt !== "")!)
    await wait(0)
  }

  it("leaves one to somebody else, once another one has loaded", async () => {
    const { answers } = open(portion("a"))
    await wait(0)
    await fail()
    expect(screen.getByText(/Couldn't load this picture/)).toBeVisible()
    await wait(1600)
    expect(shown()).toBe("2")
    await wait(5000)
    expect(answers()).toEqual([])
    await go("Choose")
    await wait(5000)
    expect(answers()).toEqual([
      { at: 0, answer: "failed" },
      { at: 1, answer: "choose" },
    ])
  })

  it("stops after three in a row, and tells nobody", async () => {
    const { answers } = open(portion("a", 1, 6))
    await wait(0)
    for (let i = 0; i < 3; i++) {
      await fail()
      await wait(1600)
    }
    expect(screen.getByRole("alert")).toHaveTextContent(/slow/)
    expect(isOff("Choose")).toBe(true)
    await wait(20_000)
    expect(answers()).toEqual([])
    await press("Try again")
    expect(shown()).toBe("1")
  })
})

describe("the end of a portion", () => {
  it("shows the chosen ones, and marks up to two as the best", async () => {
    const { answers } = open(portion("a", 1, 5))
    await wait(0)
    await go("Choose", "Choose", "Skip", "Choose", "Skip")
    const heading = screen.getByRole("heading", { name: "5 pictures seen" })
    expect(document.activeElement).toBe(heading)
    const [first, second, third] = screen.getAllByRole("button", {
      name: /^Picture/,
    })
    fireEvent.click(first)
    fireEvent.click(second)
    await wait(100)
    expect(second).toHaveAttribute("aria-pressed", "true")
    expect(third).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(third)
    expect(third).toHaveAttribute("aria-pressed", "false")
    await wait(100)
    expect(answers()).toContainEqual({ at: 0, answer: "best" })
    expect(answers()).toContainEqual({ at: 1, answer: "best" })
    fireEvent.click(first)
    await wait(100)
    expect(answers().at(-1)).toEqual({ at: 0, answer: "choose" })
    expect(third).not.toHaveAttribute("aria-disabled")
  })

  it("does not take the second tap of a double tap for “Sort more”", async () => {
    const { asks, sent } = open(portion("a", 1, 1), portion("b", 11, 2))
    await wait(0)
    await go("Choose")
    expect(isOff("Sort more")).toBe(true)
    await press("Sort more")
    expect(asks()).toHaveLength(1)
    await wait(800)
    await press("Sort more")
    await wait(100)
    expect(asks()).toEqual([{}, { after: "a" }])
    expect(shown()).toBe("11")
    // What was said goes before it asks for more.
    expect(sent.map(({ url }) => url.split("/").at(-1))).toEqual([
      "next",
      "a",
      "next",
    ])
  })

  it("says how many are left when the server has everything", async () => {
    open(portion("a", 1, 2))
    await wait(0)
    await go("Skip", "Skip")
    await wait(100)
    expect(screen.getByText("None chosen.")).toBeVisible()
    expect(screen.getByText(/198 pictures/)).toBeVisible()
  })

  it("has only one way on once everything is seen", async () => {
    for (const [inShow, name, place] of [
      [true, "See the chosen pictures", "The tab"],
      [false, "Back to Home", "Home"],
    ] as const) {
      open({ ...portion("a", 1, 2), inShow } as SortNextDto)
      // The last two of all.
      saved.left = 2
      await wait(0)
      await go("Skip", "Choose")
      await wait(800)
      expect(screen.getByRole("status")).toHaveTextContent(
        "All 300 pictures are sorted. Thank you."
      )
      expect(screen.queryByRole("button", { name: "Not now" })).toBeNull()
      expect(screen.queryByRole("button", { name: "Sort more" })).toBeNull()
      await press(name)
      expect(screen.getByText(place)).toBeVisible()
      cleanup()
    }
  })

  it("leads back to the pictures of the show", async () => {
    open(portion("a", 1, 1))
    await wait(0)
    await go("Skip")
    await wait(800)
    await press("Not now")
    expect(screen.getByText("The tab")).toBeVisible()
  })
})

describe("people who are not in the show", () => {
  it("lets them sort, and leads them home", async () => {
    open({ ...portion("a", 1, 1), inShow: false } as SortNextDto)
    await wait(0)
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/app"
    )
    await go("Skip")
    await wait(800)
    await press("Not now")
    expect(screen.getByText("Home")).toBeVisible()
  })

  it("tells nobody whether the show is there", async () => {
    open({ status: 404 })
    await wait(0)
    expect(screen.getByRole("status")).toHaveTextContent(
      /You can't open this sorting page/
    )
    expect(screen.queryByText(/show s/)).toBeNull()
    expect(screen.getByRole("link", { name: "Back to Home" })).toHaveAttribute(
      "href",
      "/app"
    )
  })
})

describe("the way out", () => {
  /** What the browser's own Back opens afterwards. */
  const before = async (router: ReturnType<typeof open>["router"]) => {
    await act(() => router.navigate(-1))
    return router.state.location.pathname
  }

  it("goes back to where they came from, and never opens this page again", async () => {
    for (const [from, name, place] of [
      ["/app/shows/s/pictures?album=chosen", "Pictures", "The tab"],
      ["/app", "Home", "Home"],
      ["/app/shows", "Shows", "All shows"],
    ] as const) {
      cameFrom = from
      const { router } = open(portion("a"))
      await wait(0)
      const link = screen.getByRole("link", { name })
      expect(link).toHaveAttribute("href", from)
      fireEvent.click(link)
      await wait(0)
      expect(screen.getByText(place)).toBeVisible()
      expect(await before(router)).toBe("/start")
      cleanup()
    }
  })

  it("takes the place of this page when the place before is another one", async () => {
    const { router } = open(portion("a"))
    await wait(0)
    fireEvent.click(screen.getByRole("link", { name: "Pictures" }))
    await wait(0)
    expect(screen.getByText("The tab")).toBeVisible()
    expect(await before(router)).toBe("/start")
  })

  it("leads from Home to the chosen pictures once all are seen, and “Not now” back Home", async () => {
    cameFrom = "/app"
    open(portion("a", 1, 1))
    saved.left = 1
    await wait(0)
    await go("Choose")
    await wait(800)
    await press("See the chosen pictures")
    expect(screen.getByText("The tab")).toBeVisible()
    cleanup()
    open(portion("a", 1, 1))
    await wait(0)
    await go("Choose")
    await wait(800)
    await press("Not now")
    expect(screen.getByText("Home")).toBeVisible()
  })

  it("does not lead people from outside to the tab of a show that they can't open", async () => {
    cameFrom = "/app/shows/s/pictures"
    open({ ...portion("a"), inShow: false } as SortNextDto)
    await wait(0)
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/app"
    )
  })

  it("is there with Escape too, which first makes an enlarged picture whole", async () => {
    cameFrom = "/app"
    open(portion("a"))
    await wait(0)
    await settle()
    // jsdom loads nothing: without sizes there is nothing to enlarge.
    for (const [of, size] of [
      [HTMLImageElement.prototype, "naturalWidth"],
      [HTMLImageElement.prototype, "naturalHeight"],
      [Element.prototype, "clientWidth"],
      [Element.prototype, "clientHeight"],
    ] as const)
      vi.spyOn(of as HTMLImageElement, size as "naturalWidth", "get")
        // Read only with the press.
        .mockReturnValue(400)
    await press("Zoom in")
    expect(button("Zoom in")).toHaveAttribute("aria-pressed", "true")
    const escape = () => fireEvent.keyDown(document.body, { key: "Escape" })
    escape()
    await wait(0)
    expect(button("Zoom in")).toHaveAttribute("aria-pressed", "false")
    escape()
    await wait(0)
    expect(screen.getByText("Home")).toBeVisible()
  })
})

describe("a slow connection", () => {
  const loading = () => screen.queryByText("Loading…")

  it("says that the picture is on its way, and then lets the buttons look off", async () => {
    open(portion("a"))
    await wait(100)
    expect(loading()).toBeNull()
    await wait(400)
    expect(loading()).toBeVisible()
    const looksOff = () => button("Choose").closest("[data-stopped]") !== null
    expect(looksOff()).toBe(false)
    await wait(2600)
    expect(looksOff()).toBe(true)
    await settle()
    expect(loading()).toBeNull()
    expect(looksOff()).toBe(false)
    expect(isOff("Choose")).toBe(false)
  })

  it("offers a new try after the first long wait, and the picture may still come", async () => {
    open(portion("a"))
    await wait(0)
    await wait(15_100)
    expect(screen.getByRole("alert")).toHaveTextContent(/slow/)
    await wait(2100)
    expect(images()).toHaveLength(1)
    // jsdom calls every picture complete, for it loads none.
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(
      false
    )
    const [slow] = images()
    await press("Try again")
    expect(screen.queryByRole("alert")).toBeNull()
    // The old request ends, and then there is a new one with its whole time.
    expect(slow).not.toHaveAttribute("src")
    await wait(2100)
    expect(shown()).toBe("1")
    await wait(14_000)
    expect(screen.queryByRole("alert")).toBeNull()
    await settle()
    expect(isOff("Choose")).toBe(false)
  })
})

describe("when there is nothing to look at", () => {
  it.each([
    ["reading", /Looking for pictures/],
    ["google", /Couldn't read the pictures from Google Drive/],
    ["empty", /no pictures to sort/i],
    ["busy", /others/i],
    ["closed", /folder/],
    ["done", /300 pictures/],
    ["stopped", /stopped/i],
  ])("says it: %s", async (state, words) => {
    open(is(state as "done"))
    await wait(0)
    expect(screen.getByRole("status")).toHaveTextContent(words)
    expect(images()).toHaveLength(0)
    expect(screen.queryByRole("button", { name: "Choose" })).toBeNull()
  })

  it.each(["stopped", "closed"] as const)(
    "asks again by itself, for an admin may let them go on: %s",
    async (state) => {
      const { asks } = open(is(state), is(state), portion("a"))
      await wait(0)
      await wait(20_000)
      expect(asks()).toHaveLength(2)
      // They have been in Google Drive, and come back.
      const visible = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("hidden")
      fireEvent(document, new Event("visibilitychange"))
      await wait(60_000)
      expect(asks()).toHaveLength(2)
      visible.mockReturnValue("visible")
      fireEvent(document, new Event("visibilitychange"))
      await wait(0)
      expect(shown()).toBe("1")
    }
  )

  it("lets people look again themselves when a folder was closed", async () => {
    open(is("closed"), portion("a"))
    await wait(0)
    await press("Try again")
    await wait(0)
    expect(shown()).toBe("1")
  })

  it("says whose pictures these are", async () => {
    open(is("done"))
    await wait(0)
    expect(
      screen.getByRole("heading", { name: "Sort pictures: Tình Ca" })
    ).toBeVisible()
  })

  it("does not promise chosen pictures before anybody has seen one", async () => {
    open(is("closed", { left: 300 }))
    await wait(0)
    expect(screen.getByRole("link", { name: "See the pictures" })).toBeVisible()
  })

  it("thanks those who have sorted in this visit, and takes the keyboard along", async () => {
    open(portion("a", 1, 1), is("done", { left: 0 }))
    await wait(0)
    await go("Choose")
    await wait(800)
    await press("Sort more")
    await wait(100)
    expect(screen.getByRole("status")).toHaveTextContent(/Thank you\.$/)
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Sort pictures: Tình Ca" })
    )
    cleanup()
    open(is("done", { left: 0 }))
    await wait(0)
    expect(screen.getByRole("status")).not.toHaveTextContent(/Thank you/)
  })

  it("tells people from outside only that it has stopped", async () => {
    open(is("stopped", { inShow: false }))
    await wait(0)
    expect(screen.getByRole("status")).toHaveTextContent(
      /^Sorting has stopped\.$/
    )
    expect(screen.getByRole("link", { name: "Back to Home" })).toBeVisible()
  })

  it("asks again by itself while the folders are read", async () => {
    const { asks } = open(
      { ...is("done"), state: "reading" } as SortNextDto,
      portion("a")
    )
    await wait(0)
    await wait(3000)
    expect(asks()).toHaveLength(2)
    expect(shown()).toBe("1")
  })

  it("leads people of the show to its pictures when the result was removed", async () => {
    open({ status: 404, reason: "sort/gone" })
    await wait(0)
    expect(screen.getByRole("status")).toHaveTextContent(
      "Nobody is sorting pictures here any more."
    )
    expect(
      screen.getByRole("link", { name: "See the pictures" })
    ).toHaveAttribute("href", "/app/shows/s/pictures")
  })
})

describe("without a connection", () => {
  it("goes on with what has loaded, and says what waits", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true)
    open(portion("a", 1, 4))
    await wait(0)
    await settle()
    online.mockReturnValue(false)
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")))
    fireEvent(window, new Event("offline"))
    await press("Skip")
    await go("Choose")
    await wait(6000)
    expect(shown()).toBe("3")
    expect(screen.getByText(/offline\. Your last 2 answers/)).toBeVisible()
  })

  it("does not blame the network when only the server is away", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true)
    open(portion("a", 1, 4))
    await wait(0)
    await settle()
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("refused")))
    await press("Skip")
    await wait(6000)
    expect(
      screen.getByText(/^Can't reach Lossify\. Your last answer/)
    ).toBeVisible()
    cleanup()
    open(portion("a"))
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("refused")))
    await wait(100)
    expect(screen.getByRole("status")).toHaveTextContent(
      /^Can't reach Lossify right now/
    )
  })

  it("asks again for everything that did not load meanwhile", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true)
    const { answers } = open(portion("a", 1, 5))
    await wait(0)
    await settle()
    online.mockReturnValue(false)
    fireEvent(window, new Event("offline"))
    const fail = () =>
      images()
        .filter((img) => img.alt === "")
        .forEach((img) => fireEvent.error(img))
    fail()
    await wait(2000)
    fail()
    await press("Skip")
    expect(
      screen.getByText("You need a connection to sort pictures.")
    ).toBeVisible()
    online.mockReturnValue(true)
    fireEvent(window, new Event("online"))
    await wait(3000)
    expect(shown()).toBe("2")
    await go("Choose", "Choose", "Choose", "Choose")
    await wait(5000)
    expect(answers().map(({ answer }) => answer)).toEqual([
      "skip",
      ...Array.from({ length: 4 }, () => "choose"),
    ])
  })
})
