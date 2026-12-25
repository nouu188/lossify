import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const HEALTH = '{"status":"ok","db":"ok"}'

/** Runs the check with these answers in place of the network: `status text`, "+" in front for one of our server's own. */
function run(answers: Record<string, string>, ...args: string[]) {
  const stub = `
    const answers = ${JSON.stringify(answers)}
    globalThis.fetch = async (url) => {
      const [, own, status, text] = /^(\\+?)(\\d+) ?(.*)$/s.exec(answers[url] ?? "404")
      return new Response(text, { status: Number(status), headers: own ? { "x-trace-id": "t" } : {} })
    }`
  const { stdout } = spawnSync(
    process.execPath,
    [
      "--import",
      `data:text/javascript,${encodeURIComponent(stub)}`,
      "../deploy/check-online.mjs",
      ...args,
    ],
    { encoding: "utf8", timeout: 20_000 }
  )
  return stdout
}
function check(answers: Record<string, string>) {
  const stdout = run(
    answers,
    "https://page.example",
    "https://lossify.onrender.com"
  )
  return (n: number) =>
    stdout
      .split("\n")
      .filter((line) => line.startsWith(`${String(n).padStart(2)}  `))
      .join("\n")
}
const PAGE = { "https://page.example": '200 <div id="root">' }

describe("the check of the page online", () => {
  it("says at once that the secrets differ, and does not wait for a server that is awake", () => {
    const said = check({
      ...PAGE,
      // The server takes the page for a stranger: a short health, and nothing else.
      "https://page.example/api/health": `200 ${HEALTH}`,
      "https://page.example/api/auth/config": "403",
      "https://lossify.onrender.com/api/auth/config": "403",
    })
    expect(said(5)).toContain("OK")
    expect(said(6)).toMatch(/WRONG .*ORIGIN_SECRET/)
    expect(said(12)).toContain("OK")
  }, 30_000)

  it("tells a server that is closed from one that is open, and from a page of somebody else", () => {
    const direct = (answer: string) =>
      check({
        ...PAGE,
        "https://page.example/api/health": `+200 ${HEALTH}`,
        "https://page.example/api/auth/config": "+403 {}",
        "https://lossify.onrender.com/api/auth/config": answer,
      })(12)
    expect(direct("403")).toContain("OK")
    expect(direct("+200 {}")).toMatch(/WRONG .*ORIGIN_SECRET is missing/)
    expect(direct("403 <h1>Forbidden</h1>")).toContain("WRONG")
  }, 60_000)

  it("says at once that there is no server yet, instead of waiting for one", () => {
    const { routes } = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      routes: { dest?: string }[]
    }
    const isSet = !routes.some(({ dest }) => dest?.includes("not-set.invalid"))
    const said = run(
      { ...PAGE, "https://page.example/api/health": "502" },
      "https://page.example",
      ...(isSet ? ["https://not-set.invalid"] : [])
    )
    expect(said).toMatch(/ 5 {2}WRONG {2}The page has no server yet/)
    expect(said).not.toContain("log at Render")
  }, 30_000)

  it("knows our server from another one, before its address is published", () => {
    const at = "https://lossify.onrender.com"
    const look = (config: string, health = `200 ${HEALTH}`) =>
      run(
        { [`${at}/api/health`]: health, [`${at}/api/auth/config`]: config },
        "--server",
        at
      )
    expect(look("403")).toMatch(
      /12 {2}OK [^]*Everything that can be seen from outside is right/
    )
    expect(look("+200 {}")).toMatch(/12 {2}WRONG .*ORIGIN_SECRET is missing/)
    for (const foreign of ["200 <p>Hello</p>", "404", "403 <h1>No</h1>"])
      expect(look(foreign)).toMatch(/12 {2}WRONG .*Do not publish this address/)
    for (const wrong of ["https://a.example", "https://a.b.onrender.com"])
      expect(run({}, "--server", wrong)).toMatch(/12 {2}WRONG/)
    expect(run({}, "--server")).toBe("")
  }, 90_000)
})
