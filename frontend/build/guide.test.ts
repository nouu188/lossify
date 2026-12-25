import { existsSync, readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

/*
 * deploy/ONLINE.md leads somebody through four websites who cannot read the code. What it says about Lossify has to be so:
 * the values that Render asks for, the numbers of the check, and the sentences that the app shows.
 */
const read = (path: string) => readFileSync(`../${path}`, "utf8")
const english = read("deploy/ONLINE.md")
const vietnamese = read("deploy/ONLINE.vi.md")
const guides = [
  ["English", english],
  ["Vietnamese", vietnamese],
] as const

const textsOf = (language: string) =>
  readdirSync(`src/texts/${language}`, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".ts"))
    .map((name) => read(`frontend/src/texts/${language}/${name}`))
    .join("\n")
/** The first cells of the table under a heading of the guide. */
const firstCells = (guide: string, heading: RegExp) => {
  const part = guide.split(/^## /m).find((one) => heading.test(one)) ?? ""
  return [...part.matchAll(/^\s*\| ([^|]+) \|/gm)].map(([, cell]) =>
    cell.trim()
  )
}

describe.each(guides)("the %s guide", (_language, guide) => {
  it("names every value that Render asks for, and no other", () => {
    const asked = [
      ...read("render.yaml").matchAll(/- key: (\w+)\n\s+sync: false/g),
    ].map(([, key]) => key)
    expect(asked.length).toBeGreaterThan(5)
    const named = firstCells(guide, /^\S+ 4\. /)
      .map((cell) => /^`(\w+)`$/.exec(cell)?.[1])
      .filter(Boolean)
    expect(named.sort()).toEqual(asked.sort())
  })

  const part = (heading: RegExp) =>
    guide.split(/^## /m).find((one) => heading.test(one)) ?? ""

  it("keeps the service away that costs money with every question", () => {
    expect(part(/^(Four rules|Bốn điều)/)).toContain("`ANTHROPIC_API_KEY`")
    expect(part(/^(Every month|Mỗi tháng)/)).toContain("`ANTHROPIC_API_KEY`")
  })

  it("takes the real database out of the terminal after each use", () => {
    for (const heading of [/^\S+ 6\. /, /^(Every month|Mỗi tháng)/])
      expect(part(heading)).toMatch(
        /yarn db:backup[^]*unset DATABASE_URL DATABASE_TOKEN/
      )
  })

  it("goes live with a new secret, so that no old deployment gets in", () => {
    const live = part(/^\S+ 7\. /)
    expect(live).toMatch(/^1\. .*`ORIGIN_SECRET`.*`openssl rand -hex 32`/m)
    expect(live).toMatch(/^2\. Vercel.*Preview.*Production/m)
    expect(live).toMatch(/^3\. Render.*`ORIGIN_SECRET`.*`APP_ORIGIN`/m)
  })

  it("says from which amount on the pictures stop", () => {
    const all = Number(
      /SENT_MAX_MB\n\s+value: "(\d+)"/.exec(read("render.yaml"))![1]
    )
    const says = (share: number) => {
      const amount = String((all * share) / 1000)
      return guide === vietnamese ? amount.replace(".", ",") : amount
    }
    const budget = read("backend/src/modules/backstage/picture-budget.ts")
    const small = Number(/LARGE_UNTIL = ([\d.]+)/.exec(budget)![1])
    const none = Number(/ALL_UNTIL = ([\d.]+)/.exec(budget)![1])
    expect(guide).toContain(`${says(small)} GB`)
    expect(guide).toContain(`${says(none)} GB`)
  })

  it("says what to do for each number of the check", () => {
    const numbers = firstCells(guide, /^\S+ 6\. /)
      .filter((cell) => /^[\d, ]+$/.test(cell))
      .flatMap((cell) => cell.split(", ").map(Number))
    expect(numbers).toEqual(Array.from({ length: 12 }, (_, at) => at + 1))
  })

  it("quotes the line of vercel.json that has to be changed", () => {
    const line = '"dest": "https://not-set.invalid/api/$1"'
    const now = read("frontend/vercel.json")
    // Once the server is set, the line has its address.
    if (now.includes("not-set.invalid")) expect(now).toContain(line)
    expect(guide).toContain(line)
  })

  it("leads to files that are there", () => {
    for (const [, path] of guide.matchAll(
      /`((?:backend|frontend|deploy)\/[\w./-]+\.\w+)`/g
    ))
      expect(existsSync(`../${path}`), path).toBe(true)
  })
})

it("has the same steps, points and commands in both languages", () => {
  const shape = (guide: string) => ({
    parts: guide.match(/^## /gm)?.length,
    points: guide.match(/^\d+\. /gm),
    rows: guide.match(/^\s*\|/gm)?.length,
    commands: guide.match(/yarn [\w:]+|turso db [\w ]+|openssl [\w -]+/g),
  })
  expect(shape(vietnamese)).toEqual(shape(english))
})

it.each([
  [
    "en",
    english,
    [
      "Lossify hasn't started yet",
      "the free plan of the database is used up",
      "as many pictures as it can this month",
      "Other companies",
    ],
  ],
  [
    "vi",
    vietnamese,
    [
      "Lossify vẫn chưa khởi động xong",
      "đã hết hạn mức miễn phí của cơ sở dữ liệu",
      "Lossify đã gửi hết lượng ảnh của tháng này",
      "Yêu cầu này đã bị chặn",
      "Công ty khác",
    ],
  ],
])("quotes what the app says (%s)", (language, guide, sentences) => {
  const texts =
    textsOf(language) + read("frontend/src/contracts/problem-words.ts")
  for (const sentence of sentences) {
    expect(guide).toContain(sentence)
    expect(texts, sentence).toContain(sentence)
  }
})
