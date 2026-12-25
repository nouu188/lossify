import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"

const ORIGIN = "https://lossify.test"
const code = readFileSync("public/sw.js", "utf8")

const file = (body: string) =>
  new Response(body, { headers: { "content-type": "text/javascript" } })
const page = (entry: string) =>
  new Response(
    `<script type="module" crossorigin src="/assets/${entry}"></script>`,
    { headers: { "content-type": "text/html" } }
  )

/** Runs public/sw.js with storage and a network the test controls. */
function startWorker() {
  const stored = new Map<string, Map<string, Response>>()
  const disk = { full: false }
  const network: Record<string, () => Response> = {}
  const keyOf = (request: string | { url: string }) =>
    new URL(typeof request === "string" ? request : request.url, ORIGIN).href
  const caches = {
    open: async (name: string) => {
      const cache = stored.get(name) ?? new Map<string, Response>()
      stored.set(name, cache)
      return {
        match: async (key: string) => cache.get(keyOf(key))?.clone(),
        put: async (key: string, response: Response) => {
          if (disk.full) throw new DOMException("Full", "QuotaExceededError")
          cache.set(keyOf(key), response)
        },
        keys: async () => [...cache.keys()].map((url) => ({ url })),
        delete: async (key: { url: string }) => cache.delete(keyOf(key)),
      }
    },
    keys: async () => [...stored.keys()],
    delete: async (name: string) => stored.delete(name),
  }
  const answer = async (request: string | { url: string }) => {
    const { pathname } = new URL(keyOf(request))
    if (!network[pathname]) throw new TypeError("Failed to fetch")
    return network[pathname]()
  }
  const listeners: Record<string, (event: unknown) => void> = {}
  const self = {
    location: { origin: ORIGIN },
    clients: { claim: async () => undefined },
    skipWaiting: () => undefined,
    addEventListener: (type: string, listener: (event: unknown) => void) =>
      (listeners[type] = listener),
  }
  new Function("self", "caches", "fetch", code)(self, caches, vi.fn(answer))

  /** Sends an event and waits for everything the worker does with it. */
  const send = async (type: string, event: object) => {
    const work: Promise<unknown>[] = []
    let response: Promise<Response> | undefined
    listeners[type]({
      ...event,
      waitUntil: (promise: Promise<unknown>) => work.push(promise),
      respondWith: (promise: Promise<Response>) => (response = promise),
    })
    const result = await response
    await Promise.all(work)
    return result
  }
  return {
    network,
    disk,
    names: () => [...stored.keys()],
    files: () =>
      [...(stored.get("lossify-assets-v2")?.keys() ?? [])].map(
        (url) => new URL(url).pathname
      ),
    keptPage: () =>
      stored.get("lossify-page-v2")?.get(`${ORIGIN}/`)?.clone().text(),
    store: (name: string, path: string, response: Response) =>
      caches.open(name).then((cache) => cache.put(path, response)),
    activate: () => send("activate", {}),
    keep: (...paths: string[]) =>
      send("message", {
        data: { type: "keep", urls: paths.map((path) => ORIGIN + path) },
      }),
    get: (path: string, mode = "cors") =>
      send("fetch", { request: { method: "GET", mode, url: ORIGIN + path } }),
  }
}

describe("service worker", () => {
  let worker: ReturnType<typeof startWorker>
  beforeEach(async () => {
    worker = startWorker()
    worker.network["/"] = () => page("main-A.js")
    worker.network["/assets/main-A.js"] = () => file("A")
    worker.network["/assets/stage-A.js"] = () => file("A")
    await worker.keep("/assets/main-A.js", "/assets/stage-A.js", "/api/me")
  })

  it("keeps the page and the files it runs on", async () => {
    expect(worker.files()).toEqual(["/assets/main-A.js", "/assets/stage-A.js"])
    expect(await worker.keptPage()).toContain("main-A.js")
  })

  it("opens the kept page without signal, and leaves it alone when a newer one passes by", async () => {
    worker.network["/app"] = () => page("main-B.js")
    expect(await (await worker.get("/app", "navigate"))?.text()).toContain(
      "main-B.js"
    )
    delete worker.network["/app"]
    expect(await (await worker.get("/app", "navigate"))?.text()).toContain(
      "main-A.js"
    )
  })

  it("opens the kept page when a proxy says that the server is down", async () => {
    worker.network["/app"] = () => new Response("Bad gateway", { status: 502 })
    expect(await (await worker.get("/app", "navigate"))?.text()).toContain(
      "main-A.js"
    )
  })

  it("replaces the kept page only when every file of the new release is stored", async () => {
    worker.network["/"] = () => page("main-B.js")
    worker.network["/assets/main-B.js"] = () => file("B")
    await worker.keep("/assets/main-B.js", "/assets/stage-B.js")
    expect(await worker.keptPage()).toContain("main-A.js")

    worker.network["/assets/stage-B.js"] = () => file("B")
    await worker.keep("/assets/main-B.js", "/assets/stage-B.js")
    expect(await worker.keptPage()).toContain("main-B.js")
  })

  it("does not take the page of a release that is not the one running", async () => {
    worker.network["/"] = () => page("main-B.js")
    await worker.keep("/assets/main-A.js", "/assets/stage-A.js")
    expect(await worker.keptPage()).toContain("main-A.js")
  })

  it("never stores an error or a page in place of a file", async () => {
    worker.network["/assets/gone.js"] = () => page("main-B.js")
    worker.network["/assets/broken.js"] = () =>
      new Response("no", { status: 500 })
    await worker.get("/assets/gone.js")
    await worker.get("/assets/broken.js")
    expect(worker.files()).toEqual(["/assets/main-A.js", "/assets/stage-A.js"])
  })

  it("still answers when the device has no room left", async () => {
    worker.disk.full = true
    worker.network["/assets/new.js"] = () => file("new")
    expect(await (await worker.get("/assets/new.js"))?.text()).toBe("new")
  })

  it("drops the files the kept page does not need when there are too many", async () => {
    for (let i = 0; i < 170; i++)
      await worker.store(
        "lossify-assets-v2",
        `/assets/old-${i}.js`,
        file("old")
      )
    await worker.keep("/assets/main-A.js", "/assets/stage-A.js")
    expect(worker.files()).toHaveLength(160)
    expect(worker.files()).toEqual(
      expect.arrayContaining([
        "/assets/main-A.js",
        "/assets/stage-A.js",
        "/assets/old-169.js",
      ])
    )
  })

  it("removes the caches of earlier versions", async () => {
    await worker.store("lossify-assets-v1", "/assets/old.js", file("old"))
    await worker.activate()
    expect(worker.names().sort()).toEqual([
      "lossify-assets-v2",
      "lossify-page-v2",
    ])
  })
})
