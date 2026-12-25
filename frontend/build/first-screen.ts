import { gzipSync } from "node:zlib"

import type { Plugin, Rollup } from "vite"

import { LIMITS } from "../src/contracts/constants.ts"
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
  /**
   * Answers that those pages and the frame around them will ask for, word for word as they do. A name in it stands for:
   * $1: the first group in `path`, $managed: the same, only for who runs shows
   * $club: the club in use, $managedClub and $clubOfAdmin: the same, only for who runs shows and for its admins
   * $member: the reader there
   * $today, $monday: as many days from then on as can be asked for, $weeks: those around this week that somebody sees
   * and copies from while they mark their free time; all in the club's time zone
   */
  data: string[]
  /**
   * The most that may arrive before its first picture: scripts, styles and the Vietnamese texts, in KB as gzip packs
   * them. The build fails above it. Each has about 5 KB of room.
   */
  maxKb: number
}

/** Many small files wait for each other and pack worse than a few larger ones. */
const MAX_FILES = 50

const PAGES = "src/pages/"
const ME = "/api/me"
const SHOW = `${PAGES}show/show-layout.tsx`
const CLUB = `${PAGES}club/club-layout.tsx`
/** What the frame asks for, on every page that has it. */
const FRAME = [ME, "/api/workspaces/$club/ai", "/api/workspaces/$club/spaces"]
const LINEUP = [
  "/api/spaces/$1",
  "/api/spaces/$1/songs",
  "/api/spaces/$1/members",
]
const SCHEDULE = [
  ...FRAME,
  ...LINEUP,
  "/api/spaces/$1/rehearsals",
  "/api/spaces/$1/rehearsal-polls",
]
const OWN_FREE_TIME =
  "/api/workspaces/$club/members/$member/availability?$today"

/** First match wins. Leaving a page out is harmless: it then loads one step later. */
const FIRST_SCREENS: FirstScreen[] = [
  {
    path: "^/login$",
    maxKb: 365,
    pages: [`${PAGES}public/login-page.tsx`],
    data: [ME, "/api/auth/config"],
  },
  {
    path: "^/join/([^/]+)",
    maxKb: 370,
    pages: [`${PAGES}public/join-page.tsx`],
    data: [ME, "/api/auth/config", "/api/join/$1"],
  },
  {
    path: "^/start$",
    maxKb: 365,
    pages: [`${PAGES}start/start-page.tsx`],
    data: [ME, "/api/auth/config"],
  },
  {
    path: "^/privacy/?$",
    maxKb: 315,
    pages: [`${PAGES}public/privacy-page.tsx`],
    data: ["/api/auth/config"],
  },
  {
    path: "^/app/?$",
    maxKb: 360,
    pages: [`${PAGES}home/home-page.tsx`],
    data: [
      ...FRAME,
      "/api/workspaces/$club/home",
      "/api/workspaces/$managedClub/overview",
      OWN_FREE_TIME,
    ],
  },
  {
    path: "^/app/shows/?$",
    maxKb: 320,
    pages: [`${PAGES}shows/shows-page.tsx`],
    data: FRAME,
  },
  {
    path: "^/app/shows/([^/]+)/stage",
    maxKb: 375,
    pages: [`${PAGES}show/stage/stage-page.tsx`],
    texts: ["show"],
    data: [ME, ...LINEUP],
  },
  {
    path: "^/app/shows/([^/]+)/songs/",
    maxKb: 380,
    pages: [`${PAGES}song/song-page.tsx`],
    texts: ["show"],
    data: [...FRAME, ...LINEUP],
  },
  {
    path: "^/app/shows/([^/]+)/setlist",
    maxKb: 350,
    pages: [`${PAGES}show/setlist/setlist-page.tsx`],
    texts: ["show"],
    data: [...FRAME, ...LINEUP],
  },
  {
    path: "^/app/shows/([^/]+)/ideas",
    maxKb: 345,
    pages: [SHOW, `${PAGES}show/ideas/ideas-page.tsx`],
    texts: ["show"],
    data: [...FRAME, ...LINEUP],
  },
  {
    path: "^/app/shows/([^/]+)/rehearsals/(?:new|.+/(?:edit|again))",
    maxKb: 380,
    pages: [`${PAGES}show/rehearsals/rehearsal-editor-page.tsx`],
    texts: ["show"],
    data: [
      ...SCHEDULE,
      "/api/workspaces/$club",
      "/api/spaces/$1/availability?$monday",
    ],
  },
  {
    path: "^/app/shows/([^/]+)/rehearsals",
    maxKb: 370,
    pages: [SHOW, `${PAGES}show/rehearsals/rehearsals-page.tsx`],
    texts: ["show"],
    data: [
      ...SCHEDULE,
      OWN_FREE_TIME,
      "/api/spaces/$managed/availability?$monday",
    ],
  },
  {
    path: "^/app/shows/([^/]+)/people",
    maxKb: 370,
    pages: [SHOW, `${PAGES}show/people/people-page.tsx`],
    texts: ["show"],
    data: [...FRAME, ...LINEUP],
  },
  {
    path: "^/app/shows/([^/]+)/pictures/sort",
    maxKb: 335,
    pages: [`${PAGES}show/pictures/sort/sort-page.tsx`],
    texts: ["pictures"],
    data: [ME],
  },
  {
    path: "^/app/shows/([^/]+)/pictures/camera",
    maxKb: 340,
    pages: [`${PAGES}show/pictures/camera/camera-page.tsx`],
    texts: ["pictures"],
    data: [ME, "/api/spaces/$1", "/api/spaces/$1/backstage"],
  },
  {
    path: "^/app/shows/([^/]+)/pictures",
    maxKb: 375,
    pages: [SHOW, `${PAGES}show/pictures/pictures-page.tsx`],
    texts: ["show", "pictures"],
    data: [
      ...FRAME,
      "/api/spaces/$1",
      "/api/spaces/$1/members",
      "/api/spaces/$1/rehearsals",
      "/api/spaces/$1/pictures",
      "/api/spaces/$1/pictures/sort?look=visit",
      "/api/spaces/$1/backstage",
    ],
  },
  {
    path: "^/app/shows/([^/]+)/lineup/gear",
    maxKb: 380,
    pages: [SHOW, `${PAGES}show/gear/gear-page.tsx`],
    texts: ["show"],
    data: [
      ...FRAME,
      "/api/spaces/$1",
      "/api/spaces/$1/gear",
      "/api/spaces/$1/members",
    ],
  },
  {
    path: "^/app/shows/([^/]+)",
    maxKb: 390,
    pages: [SHOW, `${PAGES}show/lineup/lineup-page.tsx`],
    texts: ["show"],
    data: [
      ...FRAME,
      ...LINEUP,
      "/api/spaces/$1/rehearsals",
      // What is still to do stands above the setlist.
      "/api/spaces/$managed/rehearsal-polls",
      "/api/spaces/$managed/gear",
      "/api/spaces/$managed/availability?$monday",
    ],
  },
  {
    path: "^/app/club/?$",
    maxKb: 345,
    pages: [CLUB, `${PAGES}club/overview/overview-page.tsx`],
    texts: ["club"],
    data: [...FRAME, "/api/workspaces/$club/overview"],
  },
  {
    path: "^/app/club/people",
    maxKb: 385,
    pages: [CLUB, `${PAGES}club/people/club-people-page.tsx`],
    texts: ["club", "show"],
    data: [
      ...FRAME,
      "/api/workspaces/$club",
      "/api/workspaces/$club/members",
      "/api/workspaces/$clubOfAdmin/join-requests",
    ],
  },
  {
    path: "^/app/club/charts",
    maxKb: 345,
    pages: [CLUB, `${PAGES}club/charts/charts-page.tsx`],
    texts: ["club"],
    data: FRAME,
  },
  {
    path: "^/app/club/history",
    maxKb: 335,
    pages: [CLUB, `${PAGES}club/history/history-page.tsx`],
    texts: ["club"],
    data: FRAME,
  },
  {
    path: "^/app/club/settings",
    maxKb: 400,
    pages: [CLUB, `${PAGES}club/settings/settings-page.tsx`],
    texts: ["club", "ai"],
    data: [...FRAME, "/api/workspaces/$club", "/api/workspaces/$club/members"],
  },
  {
    path: "^/app/ai/about",
    maxKb: 315,
    pages: [`${PAGES}ai/about-ai-page.tsx`],
    texts: ["ai"],
    data: FRAME,
  },
  {
    path: "^/app/me",
    maxKb: 355,
    pages: [`${PAGES}me/me-page.tsx`],
    texts: ["ai"],
    data: [
      ...FRAME,
      "/api/workspaces/$club/calendar-link",
      "/api/workspaces/$clubOfAdmin/members",
      "/api/workspaces/$club/members/$member/availability?$weeks",
    ],
  },
  { path: "^/app/", maxKb: 310, pages: [], data: FRAME },
]

interface Membership {
  workspaceId: string
  role: string
  managesShows: boolean
  memberId: string
  timezone: string
}

/** Runs in index.html before anything else has arrived. Keep it small and without dependencies. */
export function loadFirstScreen(
  screens: [path: string, files: string[], data: string[], texts: string[]][],
  texts: Record<string, Record<string, string[]>>,
  /** How many days of free time one question may cover. */
  daysAhead: number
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
  let last: string | null = null
  try {
    last =
      JSON.parse(localStorage.getItem("Lossify.prefs.v1") ?? "{}")
        .activeWorkspaceId ?? null
  } catch {
    // Storage blocked: ask again later, the normal way.
  }
  const early: Record<string, Promise<Response>> = {}
  ;(window as unknown as { __early: typeof early }).__early = early
  const id = new RegExp(path).exec(location.pathname)?.[1] ?? ""
  const ask = (values: Record<string, string>) => {
    for (const pattern of data) {
      const url = pattern.replace(/\$\w+/g, (name) => values[name] ?? name)
      if (url.includes("$") || url in early) continue
      early[url] = fetch(url, { credentials: "same-origin" })
      // Whoever takes it handles the failure; without this an unused one would be reported as unhandled.
      early[url].catch(() => undefined)
    }
  }
  ask(last ? { $1: id, $club: last } : { $1: id })

  // The rest needs to know who is reading. The first to look at this answer, so that the app is never faster.
  early["/api/me"]
    ?.then((response) => response.clone().json())
    .then(({ memberships }: { memberships: Membership[] }) => {
      // The same choice as in use-session.ts.
      const { workspaceId, role, managesShows, memberId, timezone } =
        memberships.find((m) => m.workspaceId === last) ?? memberships.at(-1)!
      /** From midnight there on. Where the clock was changed that day it may be off: then the page asks by itself. */
      const from = (day: number, days = daysAhead) => {
        const shown = new Date(day).toLocaleString("sv", { timeZone: timezone })
        const start = 2 * day - Date.parse(`${shown.replace(" ", "T")}Z`)
        const at = (time: number) =>
          encodeURIComponent(new Date(time).toISOString())
        return `from=${at(start)}&to=${at(start + days * 864e5)}`
      }
      const today = Date.parse(
        new Date().toLocaleDateString("sv", { timeZone: timezone })
      )
      const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * 864e5
      ask({
        $1: id,
        $club: workspaceId,
        // An address with a name in it that is not here is not asked for.
        ...(role === "admin" && { $clubOfAdmin: workspaceId }),
        ...(managesShows && { $managed: id, $managedClub: workspaceId }),
        $member: memberId,
        $today: from(today),
        $monday: from(monday),
        $weeks: from(monday - 28 * 864e5, 56),
      })
    })
    // Nobody is signed in, or without a club: nothing more to ask.
    .catch(() => undefined)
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
        const packed = new Map<string, number>()
        const sizeOf = (name: string) => {
          const file = bundle[name]
          if (!packed.has(name))
            packed.set(
              name,
              gzipSync(file.type === "chunk" ? file.code : file.source).length
            )
          return packed.get(name)!
        }
        const tooHeavy = FIRST_SCREENS.flatMap(
          ({ path, pages, texts = [], maxKb }) => {
            const scripts = new Set([
              ...entry,
              ...pages.flatMap(filesOf),
              ...["core", ...texts].flatMap((pack) =>
                filesOf(`src/texts/vi/${pack}/index.ts`)
              ),
            ])
            const files = new Set(scripts)
            for (const file of scripts)
              byFile
                .get(file)
                ?.viteMetadata?.importedCss.forEach((css) => files.add(css))
            const bytes = [...files].reduce(
              (sum, name) => sum + sizeOf(name),
              0
            )
            const kb = Math.ceil(bytes / 1024)
            return kb > maxKb || files.size > MAX_FILES
              ? [
                  `${path}: ${kb} KB (${maxKb}) in ${files.size} files (${MAX_FILES})`,
                ]
              : []
          }
        )
        if (tooHeavy.length > 0)
          throw new Error(
            `first-screen: more than the limit loads before the first picture. Let what nobody sees at once load later (src/lib/late-part.ts), or raise maxKb on purpose.\n${tooHeavy.join("\n")}`
          )
        // Before the stylesheet: a script placed after it would wait until it has arrived.
        const script = `<script>(${loadFirstScreen.toString()})(${JSON.stringify(screens)},${JSON.stringify(texts)},${LIMITS.rangeMaxDays})</script>`
        return html.replace("</title>", () => `</title>\n    ${script}`)
      },
    },
  }
}
