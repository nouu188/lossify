/**
 * vercel.json, played by its written rules: https://vercel.com/docs/project-configuration (`routes`). The tests ask it what a
 * visitor gets, because nobody can ask Vercel itself before the page is online.
 */

export interface Route {
  src?: string
  dest?: string
  status?: number
  headers?: Record<string, string>
  /** Goes on with the next route, and keeps these headers. */
  continue?: boolean
  /** From here on: only what is no file. */
  handle?: "filesystem"
  transforms?: {
    type: "request.headers"
    op: "set"
    target: { key: string }
    args: string
    env?: string[]
  }[]
}

export interface Answered {
  status: number
  /** A file of the build. */
  file?: string
  /** The address that is asked instead. */
  proxy?: string
  /** What Vercel puts on the answer. */
  headers: Record<string, string>
  /** What it sets on the way to `proxy`, whatever the visitor has sent under these names. */
  sets: Record<string, string>
}

/** What stands in vercel.json until somebody has a server. ".invalid" can never be anybody's address. */
export const NO_SERVER = "https://not-set.invalid"
/** The one line of vercel.json that an owner changes. */
export const serverIn = (routes: readonly Route[]) =>
  routes.find(({ dest }) => dest?.startsWith("https://"))?.dest ?? ""

const byName = (headers: Record<string, string> = {}) =>
  Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
  )

export function answerOf(
  routes: readonly Route[],
  path: string,
  { files, env }: { files: ReadonlySet<string>; env: Record<string, string> }
): Answered {
  const answer: Answered = { status: 200, headers: {}, sets: {} }
  const fileAt = (at: string) => (at === "/" ? "/index.html" : at)
  let to = path
  for (const route of routes) {
    if (route.handle) {
      if (files.has(fileAt(to))) break
      continue
    }
    const match = new RegExp(`^(?:${route.src})$`).exec(to)
    if (!match) continue
    Object.assign(answer.headers, byName(route.headers))
    if (route.continue) continue
    answer.status = route.status ?? 200
    for (const { target, args, env: names = [] } of route.transforms ?? [])
      answer.sets[target.key.toLowerCase()] = names.reduce(
        (value, name) => value.replaceAll(`$${name}`, env[name] ?? ""),
        args
      )
    if (route.dest)
      to = route.dest.replace(/\$(\d)/g, (_, n: string) => match[Number(n)])
    if (/^https:/.test(to)) return { ...answer, proxy: to }
    if (!route.dest) return answer
    break
  }
  const file = fileAt(to)
  return files.has(file) ? { ...answer, file } : { ...answer, status: 404 }
}
