/**
 * What a browser may do with the page: one source for the server that sends it (backend/src/page.ts) and for a host that only
 * keeps the files, where the policy is written into the page itself (frontend). No imports: safe for a build script.
 * Canonical copy: <repo>/contracts/page-policy.ts, synced by scripts/sync-contracts.sh.
 */

const GOOGLE = "https://accounts.google.com/gsi/"
/** Google's view of a shared folder, and no other page of Drive. */
const DRIVE_FOLDER = "https://drive.google.com/embeddedfolderview"
/** The original of a picture, which only ever arrives as a download (`originalOf` in links.ts). */
const DRIVE_ORIGINALS = [
  "https://drive.google.com/uc",
  "https://drive.usercontent.google.com/download",
]
/** To hand on a picture as a file: the page takes it from what the browser has loaded already. */
const DRIVE_PICTURES = "https://lh3.googleusercontent.com"
const YOUTUBE = "https://www.youtube.com"
const PLAYERS = [
  YOUTUBE,
  "https://open.spotify.com",
  "https://w.soundcloud.com",
]

/** The scripts written in the page itself. Whoever makes the policy hashes each one: `'sha256-<base64>'`. */
export const inlineScripts = (html: string): string[] =>
  [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(
    ([, code]) => code
  )

const directives = (scriptHashes: readonly string[]) => [
  ["default-src", "'none'"],
  [
    "script-src",
    "'self'",
    ...scriptHashes,
    `${GOOGLE}client`,
    `${YOUTUBE}/iframe_api`,
    `${YOUTUBE}/s/player/`,
  ],
  // Inline styles: the theme switch and the menus set them. A hash here would turn 'unsafe-inline' off.
  ["style-src", "'self'", "'unsafe-inline'", `${GOOGLE}style`],
  // Google's profile pictures, and pictures in Google Drive.
  ["img-src", "'self'", "data:", "https://*.googleusercontent.com"],
  ["font-src", "'self'", "data:"],
  ["connect-src", "'self'", GOOGLE, DRIVE_PICTURES],
  ["frame-src", ...PLAYERS, GOOGLE, DRIVE_FOLDER, ...DRIVE_ORIGINALS],
  ["manifest-src", "'self'"],
  ["worker-src", "'self'"],
  ["media-src", "'self'"],
  ["base-uri", "'none'"],
  ["form-action", "'self'"],
  ["object-src", "'none'"],
]

export interface PagePolicyOptions {
  /** The page has an https address: whatever it loads from its own is https too. */
  https: boolean
}

/** Where the page has no header of its own for it: a <meta> can't say who may frame the page. FRAMES_POLICY goes with it. */
export const metaPolicy = (
  scriptHashes: readonly string[],
  { https }: PagePolicyOptions
): string =>
  [
    ...directives(scriptHashes),
    ...(https ? [["upgrade-insecure-requests"]] : []),
  ]
    .map((words) => words.join(" "))
    .join(";")

/** Nobody may put the page into a frame. As a header beside metaPolicy: a browser keeps to both. */
export const FRAMES_POLICY = "frame-ancestors 'none'"

/** The whole policy, for the header `Content-Security-Policy`. */
export const pagePolicy = (
  scriptHashes: readonly string[],
  options: PagePolicyOptions
): string => `${FRAMES_POLICY};${metaPolicy(scriptHashes, options)}`

const withPlayers = `(self ${PLAYERS.map((origin) => `"${origin}"`).join(" ")})`
/** For the header `Permissions-Policy`. */
export const PERMISSIONS = [
  ...["microphone", "geolocation", "payment", "usb"].map(
    (feature) => `${feature}=()`
  ),
  ...["autoplay", "encrypted-media", "fullscreen", "picture-in-picture"].map(
    (feature) => `${feature}=${withPlayers}`
  ),
  "screen-wake-lock=(self)",
  // Backstage pictures. The browser still asks the person.
  "camera=(self)",
].join(", ")

/** Every other header of the page. */
export const PAGE_HEADERS: Readonly<Record<string, string>> = {
  "Permissions-Policy": PERMISSIONS,
  // YouTube refuses to play without a referrer.
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // Google's sign-in window reports back to the page that opened it.
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
}

/** `Strict-Transport-Security`, only where the page has an https address. */
export const HTTPS_ONLY = "max-age=31536000; includeSubDomains"
