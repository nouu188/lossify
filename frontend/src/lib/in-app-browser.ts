/** The small browser inside another app, where Google signs nobody in. */
export interface InAppBrowser {
  /** null: some app, but nobody can tell which. */
  app: "Facebook" | "Messenger" | "Instagram" | "Threads" | "Zalo" | null
  os: "android" | "ios" | "other"
}

/** The apps of one company carry each other's marks, so the narrow ones come first. */
const APPS: { name: NonNullable<InAppBrowser["app"]>; mark: RegExp }[] = [
  { name: "Messenger", mark: /Messenger|Orca/ },
  { name: "Threads", mark: /Barcelona/ },
  { name: "Instagram", mark: /Instagram/ },
  { name: "Zalo", mark: /Zalo/i },
  { name: "Facebook", mark: /FBAN|FBAV|FB_IAB|IABMV/ },
]

const IPHONE = /iPhone|iPad|iPod/

const osOf = (ua: string): InAppBrowser["os"] =>
  /Android/.test(ua) ? "android" : IPHONE.test(ua) ? "ios" : "other"

/** null for a real browser, and where it is not sure: hiding Google's button from someone who could use it is worse. */
export function inAppBrowser(ua: string): InAppBrowser | null {
  const os = osOf(ua)
  const app = APPS.find(({ mark }) => mark.test(ua))?.name
  if (app) return { app, os }
  return os === "android" && ua.includes("; wv)") ? { app: null, os } : null
}

/** What this page is open in. Every page that asks for a sign-in shows only the way out there. */
export const inAppHere = () => inAppBrowser(navigator.userAgent)

/** An iPhone app that does not say its name. Lossify opened from the home screen looks the same. */
export const maybeInApp = (ua: string, fromHomeScreen: boolean): boolean =>
  IPHONE.test(ua) && !ua.includes("Safari/") && !fromHomeScreen

/**
 * What opens `address` in the phone's own browser. Works only from a tap, and none of it is promised by the apps.
 * null where no way is known: Instagram and Threads on an iPhone block it.
 */
export function wayOut(
  address: string,
  { app, os }: InAppBrowser
): string | null {
  const { protocol, host, pathname, search } = new URL(address)
  if (os === "android")
    return `intent://${host}${pathname}${search}#Intent;scheme=${protocol.slice(0, -1)};end`
  if (os === "ios" && app !== "Instagram" && app !== "Threads")
    return `x-safari-${protocol}//${host}${pathname}${search}`
  return null
}
