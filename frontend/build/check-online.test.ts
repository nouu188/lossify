import { spawnSync } from "node:child_process"
import { describe, expect, it } from "vitest"

const HEALTH = '{"status":"ok","db":"ok"}'

/** Runs the check with these answers in place of the network: `status text`, "+" in front for one of our server's own. */
function check(answers: Record<string, string>) {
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
      "https://page.example",
      "https://lossify.onrender.com",
    ],
    { encoding: "utf8", timeout: 20_000 }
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
})
