import { memberPages } from "@/app/member-pages"
import { whenIdle } from "@/lib/when-idle"
import { pageTexts } from "@/texts"

/** Loads what members need, in the language they read, then has public/sw.js keep this release: everything loaded so far and the page itself. */
async function keepRelease() {
  await Promise.all([
    ...Object.values(memberPages).map((load) => load()),
    pageTexts("show", "ai"),
  ])
  // Browsers load only the letters a page shows. Without signal, song titles need all of them.
  // Not every device has the fallback fonts (index.css): one that fails must not stop the rest.
  await Promise.allSettled([...document.fonts].map((font) => font.load()))
  const urls = performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
  navigator.serviceWorker.controller?.postMessage({ type: "keep", urls })
}

/** Installs public/sw.js, which opens the app without signal. Production builds only. */
export function keepAppOffline() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return
  const { serviceWorker } = navigator
  // Without signal nothing new can be kept; what was kept before stays.
  const keep = () => whenIdle(() => void keepRelease().catch(() => undefined))
  window.addEventListener("load", () => {
    if (serviceWorker.controller) keep()
    // On the first visit, and when a new version of the worker takes over with empty hands.
    serviceWorker.addEventListener("controllerchange", keep)
    // Private windows may refuse: the app then simply needs a connection.
    serviceWorker.register("/sw.js").catch(() => undefined)
  })
}
