import { memberPages } from "@/app/member-pages"
import { sheetCode } from "@/components/shared/sheet-code"
import { loadFull } from "@/features/backstage/load-full"
import { toasterCode } from "@/lib/toasts"
import { whenIdle } from "@/lib/when-idle"
import { pageTexts } from "@/texts"

/** Loads what members need, in the language they read, then has public/sw.js keep this release: everything loaded so far and the page itself. */
async function keepRelease() {
  await Promise.all([
    ...Object.values(memberPages).map((load) => load()),
    sheetCode.get(),
    toasterCode.get(),
    // Asked for by the frame of every page as soon as a picture waits, so above all without signal.
    import("@/features/backstage/waiting-sender"),
    // What waits can be looked at, and what is about to go.
    loadFull(),
    import("@/pages/show/pictures/camera/print-full"),
    pageTexts("show", "ai", "pictures"),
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
