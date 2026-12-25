import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { build, type Rollup } from "vite"
import { beforeAll, describe, expect, it } from "vitest"

import { AT_RENDER, online, withCard } from "./online"
import { answerOf, NO_SERVER, serverIn, type Route } from "./vercel"
import { ORIGIN_SECRET_HEADER } from "../src/contracts/constants"
import {
  FRAMES_POLICY,
  HTTPS_ONLY,
  inlineScripts,
  metaPolicy,
  PAGE_HEADERS,
} from "../src/contracts/page-policy"

const { routes, ...config } = JSON.parse(
  readFileSync("vercel.json", "utf8")
) as { routes: Route[] } & Record<string, unknown>
const HOST = "club.example"

/** What Vercel builds, with its warnings. */
let files: Map<string, string>
const warnings: string[] = []
beforeAll(async () => {
  const before = { ...process.env }
  Object.assign(process.env, {
    VERCEL: "1",
    VERCEL_PROJECT_PRODUCTION_URL: HOST,
    NODE_ENV: "production",
  })
  delete process.env.VITE_DATA_REGION
  try {
    const built = (await build({
      build: {
        write: false,
        rollupOptions: { onwarn: ({ message }) => warnings.push(message) },
      },
      logLevel: "silent",
    })) as Rollup.RollupOutput
    files = new Map(
      built.output.map((file) => [
        `/${file.fileName}`,
        file.type === "chunk" ? file.code : String(file.source),
      ])
    )
  } finally {
    process.env = before
  }
}, 60_000)

const visit = (path: string) =>
  answerOf(routes, path, {
    // The build does not name what it copies from public/.
    files: new Set([
      ...files.keys(),
      "/favicon.svg",
      "/sw.js",
      "/share-card.png",
    ]),
    env: { ORIGIN_SECRET: "the secret" },
  })
const asset = () => [...files.keys()].find((name) => name.endsWith(".js"))!
const lower = (headers: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
  )

describe("the way to the server", () => {
  it("leads to Render or, until somebody has one, to an address that can be nobody's", () => {
    // "https://something.onrender.com" that is not ours would get the cookies of everybody, and the secret.
    expect(serverIn(routes)).toMatch(
      /^https:\/\/(not-set\.invalid|[a-z0-9-]+\.onrender\.com)\/api\/\$1$/
    )
    expect(
      routes.filter(({ dest }) => dest && !dest.startsWith("/"))
    ).toHaveLength(1)
  })

  it("is no build at all where it leads to somebody else", () => {
    for (const wrong of [
      "https://lossify.onrender.com.example.org/api/$1",
      "https://lossify-onrender.com/api/$1",
      "https://a.b.onrender.com/api/$1",
      "https://x@lossify.onrender.com/api/$1",
      "http://lossify.onrender.com/api/$1",
      "https://lossify.onrender.com/$1",
      "https://lossify.onrender.com/api/$1?",
      "https://<service>.onrender.com/api/$1",
    ])
      expect(AT_RENDER.test(wrong), wrong).toBe(false)
    expect(AT_RENDER.test("https://lossify-ab12.onrender.com/api/$1")).toBe(
      true
    )

    const folder = mkdtempSync(join(tmpdir(), "online-"))
    const before = process.cwd()
    try {
      process.chdir(folder)
      const start = (dest: string) => {
        writeFileSync("vercel.json", JSON.stringify({ routes: [{ dest }] }))
        const said: string[] = []
        const plugin = online({
          VERCEL: "1",
          VERCEL_PROJECT_PRODUCTION_URL: HOST,
          VITE_DATA_REGION: "x",
        })
        const say = {
          warn: (text: string) => said.push(`warn: ${text}`),
          error: (text: string) => {
            throw new Error(text)
          },
        }
        ;(plugin.buildStart as unknown as (this: typeof say) => void).call(say)
        return said
      }
      expect(start("https://lossify.onrender.com/api/$1")).toEqual([])
      expect(start(`${NO_SERVER}/api/$1`)).toHaveLength(1)
      expect(() => start("https://lossify.example.org/api/$1")).toThrow(
        /onrender\.com/
      )
    } finally {
      process.chdir(before)
      rmSync(folder, { recursive: true })
    }
  })

  it("takes the secret along, keeps nothing and says nothing of its own about the answer", () => {
    const answer = visit("/api/spaces/s/backstage/p/small")
    expect(answer.proxy).toBe(
      serverIn(routes).replace("$1", "spaces/s/backstage/p/small")
    )
    expect(answer.sets).toEqual({ [ORIGIN_SECRET_HEADER]: "the secret" })
    expect(answer.headers).toEqual({ "x-vercel-enable-rewrite-caching": "0" })
  })

  it("does not hold the secret itself", () => {
    for (const route of routes)
      for (const { args } of route.transforms ?? [])
        expect(args).toBe("$ORIGIN_SECRET")
  })

  it("warns while something is not set", () => {
    const said = warnings.join("\n")
    expect(said).toContain("VITE_DATA_REGION")
    expect(said.includes("has no server")).toBe(
      serverIn(routes).startsWith(NO_SERVER)
    )
  })
})

describe("every page and file", () => {
  it.each([
    "/",
    "/app/shows/s/lineup",
    "/join/abcdef",
    "/favicon.svg",
    "/gone.png",
  ])("%s has the headers of the contract", (path) => {
    expect(visit(path).headers).toMatchObject(
      lower({
        ...PAGE_HEADERS,
        "Strict-Transport-Security": HTTPS_ONLY,
        "Content-Security-Policy": FRAMES_POLICY,
      })
    )
  })

  it("opens the app at any address, and asks each time whether it is new", () => {
    for (const path of ["/", "/app/shows/s/lineup", "/privacy", "/api"]) {
      const { status, file, headers } = visit(path)
      expect([path, status, file]).toEqual([path, 200, "/index.html"])
      expect(headers["cache-control"]).toBe(
        "public, max-age=0, must-revalidate"
      )
    }
    expect(visit("/sw.js").file).toBe("/sw.js")
    expect(visit("/sw.js").headers["cache-control"]).toMatch(/max-age=0/)
  })

  it("keeps the files of a build for good, and never says so of one that is missing", () => {
    expect(visit(asset())).toMatchObject({
      status: 200,
      file: asset(),
      headers: { "cache-control": "public, max-age=31536000, immutable" },
    })
    for (const path of ["/assets/old-abc.js", "/assets/none", "/robots.txt"])
      expect(visit(path)).toMatchObject({
        status: 404,
        headers: { "cache-control": "no-store" },
      })
  })

  it("is built for Vercel also when its settings keep the variables of the system from the build", () => {
    // What `apply` of the plugin and VITE_HOSTED in vite.config.ts ask for.
    expect(config.buildCommand).toBe("VERCEL=1 yarn build")
  })

  it("is no mix with what Vercel refuses beside `routes`", () => {
    for (const key of [
      "rewrites",
      "redirects",
      "headers",
      "cleanUrls",
      "trailingSlash",
    ])
      expect(config).not.toHaveProperty(key)
  })
})

describe("the page itself", () => {
  it.each(["/index.html", "/join.html"])(
    "%s has the policy with its own scripts, before all of them",
    (name) => {
      const html = files.get(name)!
      const scripts = inlineScripts(html)
      expect(scripts).toHaveLength(2)
      const policy = metaPolicy(
        scripts.map(
          (code) =>
            `'sha256-${createHash("sha256").update(code).digest("base64")}'`
        ),
        { https: true }
      )
      const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}" />`
      expect(html.split(meta)).toHaveLength(2)
      expect(html.split(meta)[0]).not.toMatch(/<(script|style|link)/)
      // The next thing a browser reads: how the page is written.
      expect(html.split(meta)[0]).toContain(`<meta charset="UTF-8" />`)
    }
  )

  it("has a card for a chat, with the picture at its whole address", () => {
    const html = files.get("/index.html")!
    expect(html).toContain(`<meta property="og:title" content="Lossify" />`)
    expect(html).toContain(
      `<meta property="og:image" content="https://${HOST}/share-card.png" />`
    )
    expect(html.match(/<title>/g)).toHaveLength(1)
    expect(html.match(/name="description"/g)).toHaveLength(1)
  })

  it("has another one for an invitation, in both languages and without an address: that would be another page", () => {
    const { file, headers } = visit("/join/abc-DEF_123")
    expect(file).toBe("/join.html")
    expect(headers["x-robots-tag"]).toBe("noindex")
    const html = files.get(file!)!
    expect(html).toMatch(/og:title" content="Tham gia .* Join the club"/)
    expect(html).not.toContain("og:url")
    // Otherwise the same page.
    const body = (page: string) => page.slice(page.indexOf("</title>"))
    expect(body(html).replace(/<meta [^>]*>\s*/g, "")).toBe(
      body(files.get("/index.html")!).replace(/<meta [^>]*>\s*/g, "")
    )
  })

  it("has no picture in its card while nobody knows where the page will be", () => {
    const html = withCard(
      `<meta name="description" content="x" />\n<title>x</title>`,
      { title: "T", description: "D" },
      undefined
    )
    expect(html).not.toContain("og:image")
  })
})
