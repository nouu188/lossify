import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import type { Plugin, Rollup } from "vite"

import { inlineScripts, metaPolicy } from "../src/contracts/page-policy.ts"
import { NO_SERVER, serverIn, type Route } from "./vercel.ts"

/** One service, and nothing before or behind it. */
export const AT_RENDER = /^https:\/\/[a-z0-9-]+\.onrender\.com\/api\/\$1$/

/** What Facebook, Messenger and Zalo show under a link. backend/src/common/page-card.ts has the same for an own server. */
interface Card {
  title: string
  description: string
  /** Missing: nobody can say which page this is. */
  url?: string
}

/** The file that vercel.json sends for /join/…: nobody asks the server for the club, it may sleep. */
const JOIN_PAGE = "join.html"
/** Both languages, and the same for an invitation and for a link to ask. */
const JOIN_CARD: Card = {
  title: "Tham gia câu lạc bộ · Join the club",
  description:
    "Mở link và đăng nhập bằng Google để tham gia câu lạc bộ trên Lossify. Open the link and sign in with Google to join the club on Lossify.",
}
const GENERAL_CARD: Card = {
  title: "Lossify",
  description: "Bài hát, phân công và lịch tập của câu lạc bộ âm nhạc.",
}

/** `origin`: where the page will be. Without it there is no picture: a chat needs its whole address. */
export function withCard(
  html: string,
  { title, description, url }: Card,
  origin: string | undefined
): string {
  const og = (property: string, content: string) =>
    `<meta property="${property}" content="${content}" />`
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    og("og:type", "website"),
    og("og:site_name", "Lossify"),
    og("og:title", title),
    og("og:description", description),
    ...(url ? [og("og:url", url)] : []),
    ...(origin
      ? [
          og("og:image", `${origin}/share-card.png`),
          og("og:image:width", "1200"),
          og("og:image:height", "630"),
        ]
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
  ]
  return html
    .replace(/<meta name="description"[^>]*>\s*/, "")
    .replace(/<title>[^<]*<\/title>/, tags.join("\n    "))
}

/** The policy in the page itself. Its hashes change with every build, so it cannot stand in vercel.json. */
export function withPolicy(html: string): string {
  const hashes = inlineScripts(html).map(
    (code) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`
  )
  const policy = metaPolicy(hashes, { https: true })
  const charset = /<meta charset="UTF-8" \/>/
  // Only what comes after it is held to it.
  if (!charset.test(html) || /<script/.test(html.split(charset)[0]))
    throw new Error("online: index.html has to begin with its charset.")
  return html.replace(
    charset,
    (first) =>
      `${first}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`
  )
}

/**
 * For a host that only keeps the files (Vercel): what an own server adds to the page when it sends it, and warnings about
 * what is not set yet. Elsewhere it does nothing. After `firstScreen`, whose script the policy has to name. Vercel sets VERCEL
 * only if a switch in its settings is on, so vercel.json sets it as well: without this the page would have no protection.
 */
export function online(env: NodeJS.ProcessEnv = process.env): Plugin {
  const host = env.VERCEL_PROJECT_PRODUCTION_URL
  const origin = host && `https://${host}`
  return {
    name: "lossify-online",
    apply: () => Boolean(env.VERCEL),
    enforce: "post",
    buildStart() {
      const { routes } = JSON.parse(readFileSync("vercel.json", "utf8")) as {
        routes: Route[]
      }
      const server = serverIn(routes)
      if (server.startsWith(NO_SERVER))
        this.warn(
          "vercel.json still has no server: /api leads nowhere. See deploy/ONLINE.md."
        )
      // Whoever has the address in this line gets the cookies of everybody, and the secret.
      else if (!AT_RENDER.test(server))
        this.error(
          `vercel.json sends /api to "${server}". It has to be https://<service>.onrender.com/api/$1: copy the address of the service at Render. See deploy/ONLINE.md.`
        )
      if (!origin)
        this.warn(
          'The page does not know its own address, so links in a chat have no picture. Turn on "Automatically expose System Environment Variables" in the settings of the project at Vercel.'
        )
      if (!env.VITE_DATA_REGION)
        this.warn(
          "VITE_DATA_REGION is not set: /privacy does not say in which country the data is. See deploy/ONLINE.md."
        )
    },
    generateBundle(_options, bundle) {
      const page = bundle["index.html"] as Rollup.OutputAsset | undefined
      if (!page) throw new Error("online: the build has no index.html.")
      const html = withPolicy(String(page.source))
      page.source = withCard(
        html,
        { ...GENERAL_CARD, ...(origin && { url: `${origin}/` }) },
        origin
      )
      this.emitFile({
        type: "asset",
        fileName: JOIN_PAGE,
        source: withCard(html, JOIN_CARD, origin),
      })
    },
  }
}
