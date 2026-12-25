import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi as vitest,
} from "vitest"

import type { OwnTexts, Pack } from "@/texts/packs"

/** A network that answers when the test says so. */
const asked: { id: string; answer: () => void; fail: () => void }[] = []
const pending = (language: string, pack: Pack) => () =>
  new Promise<{ default: OwnTexts[Pack] }>((resolve, reject) =>
    asked.push({
      id: `${language}/${pack}`,
      answer: () =>
        resolve({ default: { [pack]: language } as unknown as OwnTexts[Pack] }),
      fail: () => reject(new Error("offline")),
    })
  )
const packs = (language: string) =>
  Object.fromEntries(
    (["core", "show", "pictures", "club", "ai"] as const).map((pack) => [
      pack,
      pending(language, pack),
    ])
  )
vitest.mock("@/texts/packs", () => ({
  PACKS: { vi: packs("vi"), en: packs("en") },
}))

const answer = async (id: string, how: "answer" | "fail" = "answer") => {
  await vitest.waitFor(() =>
    expect(asked.some((one) => one.id === id)).toBe(true)
  )
  const [request] = asked.splice(
    asked.findIndex((one) => one.id === id),
    1
  )
  request[how]()
}
let texts: typeof import("@/texts")
const lang = () => document.documentElement.lang

beforeEach(async () => {
  asked.length = 0
  localStorage.clear()
  vitest.resetModules()
  texts = await import("@/texts")
})
afterEach(() => vitest.restoreAllMocks())

describe("the first language", () => {
  it("is Vietnamese for everybody who has not chosen, whatever the browser says", async () => {
    vitest.spyOn(navigator, "language", "get").mockReturnValue("en-US")
    const started = texts.startTexts()
    await answer("vi/core")
    await started
    expect(lang()).toBe("vi")
    // Nobody pays for the other one.
    expect(asked).toEqual([])
  })

  it("is the one chosen on this device", async () => {
    texts.rememberHere("en")
    const started = texts.startTexts()
    await answer("en/core")
    await started
    expect(lang()).toBe("en")
  })

  it("is the other one when only that is on the device", async () => {
    texts.rememberHere("en")
    const started = texts.startTexts()
    await answer("en/core", "fail")
    await answer("vi/core")
    await started
    expect(lang()).toBe("vi")
  })
})

describe("the first page", () => {
  it("asks for no text in a language that is not chosen", async () => {
    texts.rememberHere("en")
    // The router does this while the modules are read, before main.tsx has said anything.
    const page = texts.pageTexts("show")
    await answer("en/core")
    await answer("en/show")
    await page
    await texts.startTexts()
    expect(asked).toEqual([])
    expect(lang()).toBe("en")
  })
})

describe("a switch", () => {
  const start = async () => {
    const started = texts.startTexts()
    await answer("vi/core")
    await started
    const show = texts.loadTexts("show")
    await answer("vi/show")
    await show
  }

  it("waits until everything on the page has arrived", async () => {
    await start()
    const switched = texts.switchLanguage("en")
    await answer("en/core")
    await Promise.resolve()
    expect(lang()).toBe("vi")
    await answer("en/show")
    await switched
    expect(lang()).toBe("en")
  })

  it("changes nothing without signal, and works at the next try", async () => {
    await start()
    const failed = texts.switchLanguage("en")
    await answer("en/core", "fail")
    await expect(failed).rejects.toThrow("offline")
    expect(lang()).toBe("vi")
    asked.length = 0
    const again = texts.switchLanguage("en")
    await answer("en/core")
    await answer("en/show")
    await again
    expect(lang()).toBe("en")
  })

  it("does not even ask when the device says that it has no signal", async () => {
    await start()
    vitest.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    await expect(texts.switchLanguage("en")).rejects.toThrow("No connection")
    expect(asked).toEqual([])
  })

  it("follows the last tap, not the slowest answer", async () => {
    await start()
    const first = texts.switchLanguage("en")
    const back = texts.switchLanguage("vi")
    await answer("en/core")
    await answer("en/show")
    await Promise.all([first, back])
    expect(lang()).toBe("vi")
  })
})
