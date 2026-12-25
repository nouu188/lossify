import { describe, expect, it } from "vitest"

import { inAppBrowser, maybeInApp, wayOut } from "@/lib/in-app-browser"

const ANDROID_VIEW =
  "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36"
const IPHONE_VIEW =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90"

const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
const CHROME_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1"
const CHROME_LAPTOP =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"

describe("inAppBrowser", () => {
  it.each([
    [
      "Facebook",
      "android",
      `${ANDROID_VIEW} [FB_IAB/FB4A;FBAV/488.0.0.0.0;IABMV/1;]`,
    ],
    [
      "Facebook",
      "ios",
      `${IPHONE_VIEW} [FBAN/FBIOS;FBAV/488.0.0.0.0;FBDV/iPhone14,5]`,
    ],
    [
      "Messenger",
      "android",
      `${ANDROID_VIEW} [FB_IAB/Orca-Android;FBAV/482.0.0.0.0;]`,
    ],
    [
      "Messenger",
      "ios",
      `${IPHONE_VIEW} [FBAN/MessengerForiOS;FBAV/482.0.0.0.0;FBDV/iPhone14,5]`,
    ],
    [
      "Instagram",
      "android",
      `${ANDROID_VIEW} Instagram 355.0.0.0.0 Android (34/14; 450dpi; samsung; IABMV/1)`,
    ],
    [
      "Instagram",
      "ios",
      `${IPHONE_VIEW} Instagram 355.0.0.0.0 (iPhone14,5; iOS 17_5; vi_VN)`,
    ],
    ["Threads", "android", `${ANDROID_VIEW} Barcelona 355.0.0.0.0 Android`],
    [
      "Threads",
      "ios",
      `${IPHONE_VIEW} Barcelona 355.0.0.0.0 (iPhone14,5; iOS 17_5; vi_VN)`,
    ],
    [
      "Zalo",
      "android",
      `${ANDROID_VIEW} Zalo android/24110100 ZaloTheme/light ZaloLanguage/vi`,
    ],
    ["Zalo", "ios", `${IPHONE_VIEW} Zalo iOS/590 ZaloTheme/light`],
    [null, "android", ANDROID_VIEW],
  ] as const)("finds %s on %s", (app, os, ua) => {
    expect(inAppBrowser(ua)).toEqual({ app, os })
  })

  it.each([
    ["Chrome on Android", CHROME_ANDROID],
    ["Safari", SAFARI_IPHONE],
    ["Chrome on an iPhone", CHROME_IPHONE],
    ["Chrome on a laptop", CHROME_LAPTOP],
    ["an iPhone app without a name", IPHONE_VIEW],
  ])("leaves %s alone", (_what, ua) => {
    expect(inAppBrowser(ua)).toBeNull()
  })
})

it("suspects an iPhone app without a name, but not the home screen", () => {
  expect(maybeInApp(IPHONE_VIEW, false)).toBe(true)
  expect(maybeInApp(IPHONE_VIEW, true)).toBe(false)
  expect(maybeInApp(SAFARI_IPHONE, false)).toBe(false)
  expect(maybeInApp(CHROME_IPHONE, false)).toBe(false)
  expect(maybeInApp(CHROME_ANDROID, false)).toBe(false)
})

describe("wayOut", () => {
  const address = "https://lossify.example/login?returnTo=%2Fapp%2Fme"

  it("asks Android for the browser", () => {
    expect(wayOut(address, { app: "Facebook", os: "android" })).toBe(
      "intent://lossify.example/login?returnTo=%2Fapp%2Fme#Intent;scheme=https;end"
    )
  })

  it("asks the iPhone for Safari, where the app lets it", () => {
    expect(wayOut(address, { app: "Zalo", os: "ios" })).toBe(
      "x-safari-https://lossify.example/login?returnTo=%2Fapp%2Fme"
    )
    expect(wayOut(address, { app: "Instagram", os: "ios" })).toBeNull()
    expect(wayOut(address, { app: "Threads", os: "ios" })).toBeNull()
  })

  it("knows none on a computer", () => {
    expect(wayOut(address, { app: "Zalo", os: "other" })).toBeNull()
  })
})
