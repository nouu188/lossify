// Keeps the app's own files on the device, so reloading in a hall without signal still opens the saved lineup.
// Data is never stored here: requests to /api always go to the network.
const PAGE = "lossify-page-v2"
const ASSETS = "lossify-assets-v2"
/** Files the kept page does not need are dropped once there are more than this. */
const MAX_ASSETS = 160
/** A signal this weak counts as none: open the kept page instead of waiting. */
const SLOW_MS = 3000

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(Promise.all([self.clients.claim(), dropOldCaches()])))

/** The app has loaded and sends the files it runs on (src/app/offline-shell.ts). */
self.addEventListener("message", (event) => {
  // When something goes wrong the release kept before stays as it is.
  if (event.data?.type === "keep") event.waitUntil(keepRelease(event.data.urls).catch(() => undefined))
})

self.addEventListener("fetch", (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api")) return
  if (request.mode === "navigate") event.respondWith(pageFromNetworkFirst(request))
  else if (isAsset(url)) event.respondWith(assetFromCacheFirst(event))
})

/** Names under /assets contain a hash of the file, so a stored one is never out of date. */
function isAsset(url) {
  return url.origin === self.location.origin && url.pathname.startsWith("/assets/")
}

const isPage = (response) => response.headers.get("content-type")?.includes("text/html") ?? false

/** Broken storage must not break a page that the network can still give. */
const kept = async (name, key) => {
  try {
    return await (await caches.open(name)).match(key)
  } catch {
    return undefined
  }
}

async function pageFromNetworkFirst(request) {
  const fresh = fetch(request)
  // Every address gets the same index.html.
  const page = await kept(PAGE, "/")
  if (!page) return fresh
  const tooSlow = new Promise((resolve) => setTimeout(resolve, SLOW_MS, page))
  // A proxy answers for a server that is down: the saved lineup still opens.
  const works = fresh.then((response) => (response.status >= 500 ? page : response)).catch(() => page)
  return Promise.race([works, tooSlow])
}

async function assetFromCacheFirst(event) {
  const { url } = event.request
  const file = await kept(ASSETS, url)
  if (file) return file
  const response = await fetch(event.request)
  // Not awaited: a full disk must not hold back a file that has arrived.
  event.waitUntil(storeAsset(url, response.clone()).catch(() => undefined))
  return response
}

/** Throws unless the file is stored. A server may answer for a missing file with a page: that is not the file. */
async function storeAsset(url, response) {
  if (!response.ok || isPage(response)) throw new Error(`Not a file: ${url}`)
  await (await caches.open(ASSETS)).put(url, response)
}

/** Files first, then the page that names them: a page without its files would open blank. */
async function keepRelease(urls) {
  const page = await fetch("/", { cache: "no-cache" })
  if (!page.ok || !isPage(page)) return
  const files = urls.filter((url) => isAsset(new URL(url)))
  // A newer release may have gone online since the app was opened. Its turn comes when the app runs it.
  const [, entry] = /<script type="module"[^>]* src="([^"]+)"/.exec(await page.clone().text()) ?? []
  if (!files.some((url) => new URL(url).pathname === entry)) return

  await Promise.all(files.map(async (url) => (await kept(ASSETS, url)) ?? storeAsset(url, await fetch(url))))
  await (await caches.open(PAGE)).put("/", page)
  await dropOldAssets(new Set(files))
}

async function dropOldAssets(needed) {
  const cache = await caches.open(ASSETS)
  const stored = await cache.keys()
  const old = stored.filter((request) => !needed.has(request.url))
  await Promise.all(old.slice(0, Math.max(0, stored.length - MAX_ASSETS)).map((request) => cache.delete(request)))
}

async function dropOldCaches() {
  const names = await caches.keys()
  await Promise.all(names.filter((name) => name !== PAGE && name !== ASSETS).map((name) => caches.delete(name)))
}
