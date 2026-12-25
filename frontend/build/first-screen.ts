import type { Plugin, Rollup } from "vite"

import { LANGUAGES } from "../src/contracts/language.ts"

const PACKS = ["core", "show", "pictures", "club", "ai"] as const
type Pack = (typeof PACKS)[number]

interface FirstScreen {
  /** Matched against the address the person opens. */
  path: string
  /** Page modules the router will ask for. */
  pages: string[]
  /** Texts they show, besides those of all pages: the same as in src/app/router.tsx. */
  texts?: Pack[]
  /** Answers those pages will ask for. $club is the club last used on this device, $1 the first group in `path`. */
  data: string[]
}

const PAGES = "src/pages/"
const ME = "/api/me"
const SHOW = `${PAGES}show/show-layout.tsx`
const CLUB = `${PAGES}club/club-layout.tsx`
const SHOW_DATA = [ME, "/api/spaces/$1", "/api/spaces/$1/songs"]

/** First match wins. Leaving a page out is harmless: it then loads one step later. */
const FIRST_SCREENS: FirstScreen[] = [
  {
    path: "^/login$",
    pages: [`${PAGES}public/login-page.tsx`],
    data: ["/api/auth/config"],
  },
  {
    path: "^/join/([^/]+)",
    pages: [`${PAGES}public/join-page.tsx`],
    data: [ME, "/api/auth/config", "/api/join/$1"],
  },
  {
    path: "^/start$",
    pages: [`${PAGES}start/start-page.tsx`],
    data: [ME, "/api/auth/config"],
  },
  {
    path: "^/privacy/?$",
    pages: [`${PAGES}public/privacy-page.tsx`],
    data: ["/api/auth/config"],
  },
  {
    path: "^/app/?$",
    pages: [`${PAGES}home/home-page.tsx`],
    data: [ME, "/api/workspaces/$club/home"],
  },
  {
    path: "^/app/shows/?$",
    pages: [`${PAGES}shows/shows-page.tsx`],
    data: [ME, "/api/workspaces/$club/spaces"],
  },
  {
    path: "^/app/shows/([^/]+)/stage",
    pages: [`${PAGES}show/stage/stage-page.tsx`],
    texts: ["show"],
    data: SHOW_DATA,
  },
  {
    path: "^/app/shows/([^/]+)/songs/",
    pages: [`${PAGES}song/song-page.tsx`],
    texts: ["show"],
    data: SHOW_DATA,
  },
  {
    path: "^/app/shows/([^/]+)/setlist",
    pages: [`${PAGES}show/setlist/setlist-page.tsx`],
    texts: ["show"],
    data: SHOW_DATA,
  },
  {
    path: "^/app/shows/([^/]+)/ideas",
    pages: [SHOW, `${PAGES}show/ideas/ideas-page.tsx`],
    texts: ["show"],
    data: SHOW_DATA,
  },
  {
    path: "^/app/shows/([^/]+)/rehearsals/(?:new|.+/edit)",
    pages: [`${PAGES}show/rehearsals/rehearsal-editor-page.tsx`],
    texts: ["show"],
    data: SHOW_DATA,
  },
  {
    path: "^/app/shows/([^/]+)/rehearsals",
    pages: [SHOW, `${PAGES}show/rehearsals/rehearsals-page.tsx`],
    texts: ["show"],
    data: SHOW_DATA,
  },
  {
    path: "^/app/shows/([^/]+)/people",
    pages: [SHOW, `${PAGES}show/people/people-page.tsx`],
    texts: ["show"],
    data: SHOW_DATA,
  },
  {
    path: "^/app/shows/([^/]+)/pictures",
    pages: [SHOW, `${PAGES}show/pictures/pictures-page.tsx`],
    texts: ["show", "pictures"],
    data: [ME, "/api/spaces/$1", "/api/spaces/$1/pictures"],
  },
  {
    path: "^/app/shows/([^/]+)/lineup/gear",
    pages: [SHOW, `${PAGES}show/gear/gear-page.tsx`],
    texts: ["show"],
    data: [ME, "/api/spaces/$1", "/api/spaces/$1/gear"],
  },
  {
    path: "^/app/shows/([^/]+)",
    pages: [SHOW, `${PAGES}show/lineup/lineup-page.tsx`],
    texts: ["show"],
    data: SHOW_DATA,
  },
  {
    path: "^/app/club/?$",
    pages: [CLUB, `${PAGES}club/overview/overview-page.tsx`],
    texts: ["club"],
    data: [
      ME,
      "/api/workspaces/$club/overview",
      "/api/workspaces/$club/spaces",
    ],
  },
  {
    path: "^/app/club/people",
    pages: [CLUB, `${PAGES}club/people/club-people-page.tsx`],
    texts: ["club", "show"],
    data: [ME, "/api/workspaces/$club/members", "/api/workspaces/$club/spaces"],
  },
  {
    path: "^/app/club/charts",
    pages: [CLUB, `${PAGES}club/charts/charts-page.tsx`],
    texts: ["club"],
    data: [ME],
  },
  {
    path: "^/app/club/history",
    pages: [CLUB, `${PAGES}club/history/history-page.tsx`],
    texts: ["club"],
    data: [ME],
  },
  {
    path: "^/app/club/settings",
    pages: [CLUB, `${PAGES}club/settings/settings-page.tsx`],
    texts: ["club", "ai"],
    data: [ME, "/api/workspaces/$club"],
  },
  {
    path: "^/app/ai/about",
    pages: [`${PAGES}ai/about-ai-page.tsx`],
    texts: ["ai"],
    data: [ME],
  },
  {
    path: "^/app/me",
    pages: [`${PAGES}me/me-page.tsx`],
    texts: ["ai"],
    data: [ME],
  },
  { path: "^/app/", pages: [], data: [ME] },
]

/** Runs in index.html before anything else has arrived. Keep it small and without dependencies. */
function loadFirstScreen(
  screens: [path: string, files: string[], data: string[], texts: string[]][],
  texts: Record<string, Record<string, string[]>>
) {
  const screen = screens.find(([path]) =>
    new RegExp(path).test(location.pathname)
  )
  const [path, files, data, packs] = screen ?? ["", [], [], []]
  // The language is set in the head of index.html, before this runs.
  const own = texts[document.documentElement.lang]
  const words = ["core", ...packs].flatMap((pack) => own[pack])
  for (const file of new Set([...files, ...words])) {
    const link = document.createElement("link")
    link.rel = "modulepreload"
    link.crossOrigin = ""
    link.href = file
    document.head.append(link)
  }
  if (!screen) return
  let club: string | null = null
  try {
    club =
      JSON.parse(localStorage.getItem("Lossify.prefs.v1") ?? "{}")
        .activeWorkspaceId ?? null
  } catch {
    // Storage blocked: ask again later, the normal way.
  }
  const early: Record<string, Promise<Response>> = {}
  for (const pattern of data) {
    if (pattern.includes("$club") && !club) continue
    const url = pattern
      .replace("$club", club ?? "")
      .replace("$1", new RegExp(path).exec(location.pathname)?.[1] ?? "")
    early[url] = fetch(url, { credentials: "same-origin" })
    // Whoever takes it handles the failure; without this an unused one would be reported as unhandled.
    early[url].catch(() => undefined)
  }
  ;(window as unknown as { __early: typeof early }).__early = early
}

/**
 * Without this a visit takes four steps, each waiting for the one before: app code, page code, who am I, data.
 * index.html knows the address, so it asks for the page code and the data right away.
 */
export function firstScreen(): Plugin {
  return {
    name: "lossify-first-screen",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        if (!bundle) return html
        const chunks = Object.values(bundle).filter(
          (file): file is Rollup.OutputChunk => file.type === "chunk"
        )
        const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]))
        const withImports = (
          file: string,
          seen = new Set<string>()
        ): Set<string> => {
          if (!seen.has(file)) {
            seen.add(file)
            byFile.get(file)?.imports.forEach((next) => withImports(next, seen))
          }
          return seen
        }
        // Vite already preloads what the entry needs.
        const entry = new Set(
          chunks
            .filter((chunk) => chunk.isEntry)
            .flatMap((chunk) => [...withImports(chunk.fileName)])
        )
        const filesOf = (page: string) => {
          const chunk = chunks.find((candidate) =>
            candidate.moduleIds.some((id) => id.endsWith(`/${page}`))
          )
          if (!chunk)
            throw new Error(
              `first-screen: no chunk for ${page}. Was the page moved?`
            )
          return [...withImports(chunk.fileName)].filter(
            (file) => !entry.has(file)
          )
        }
        const urls = (files: string[]) =>
          [...new Set(files)].map((file) => `/${file}`)
        const screens = FIRST_SCREENS.map(
          ({ path, pages, data, texts = [] }) => [
            path,
            urls(pages.flatMap(filesOf)),
            data,
            texts,
          ]
        )
        const texts = Object.fromEntries(
          LANGUAGES.map((language) => [
            language,
            Object.fromEntries(
              PACKS.map((pack) => [
                pack,
                urls(filesOf(`src/texts/${language}/${pack}/index.ts`)),
              ])
            ),
          ])
        )
        // Everybody would load it, and one of the two languages for nothing.
        const isText = (id: string) => /src\/texts\/(vi|en)\//.test(id)
        for (const file of entry)
          if (byFile.get(file)?.moduleIds.some(isText))
            throw new Error(
              `first-screen: ${file} holds texts of one language. Import them only in src/texts/packs.ts.`
            )
        // Before the stylesheet: a script placed after it would wait until it has arrived.
        const script = `<script>(${loadFirstScreen.toString()})(${JSON.stringify(screens)},${JSON.stringify(texts)})</script>`
        return html.replace("</title>", () => `</title>\n    ${script}`)
      },
    },
  }
}
