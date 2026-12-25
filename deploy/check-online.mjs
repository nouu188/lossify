// Is the page online set up as it should be? Asks it from outside, like a visitor. It changes nothing and needs no key.
//   node deploy/check-online.mjs https://<your page>.vercel.app [https://<your server>.onrender.com]
//   node deploy/check-online.mjs --server https://<your server>.onrender.com
// The second one comes before the address of the server goes into frontend/vercel.json: is it ours, and is it closed?
// The numbers are those of the table in deploy/ONLINE.md. Without the second address it takes the one from frontend/vercel.json.
import { createHash, randomInt } from "node:crypto"
import { readFileSync } from "node:fs"

import {
  FRAMES_POLICY,
  HTTPS_ONLY,
  inlineScripts,
  metaPolicy,
  PAGE_HEADERS,
} from "../contracts/page-policy.ts"

const WAKES_IN_MS = 4 * 60_000
const ANSWER_MS = 130_000

const args = process.argv.slice(2)
const isServerOnly = args[0] === "--server"
const [pageArg, serverArg] = isServerOnly ? [undefined, args[1]] : args
const originOf = (text) => {
  try {
    const { protocol, origin } = new URL(text)
    return protocol === "https:" ? origin : undefined
  } catch {
    return undefined
  }
}
const page = originOf(pageArg)
if (
  isServerOnly
    ? !originOf(serverArg)
    : !page || (serverArg && !originOf(serverArg))
) {
  console.error(
    `Usage: node deploy/check-online.mjs https://<your page>.vercel.app [https://<your server>.onrender.com]
   or: node deploy/check-online.mjs --server https://<your server>.onrender.com`
  )
  process.exit(2)
}
const written = JSON.parse(
  readFileSync(new URL("../frontend/vercel.json", import.meta.url), "utf8")
).routes.find(({ dest }) => dest?.startsWith("https://"))?.dest
const server = originOf(serverArg ?? written)
const hasServer = Boolean(server) && !server.endsWith(".invalid")

let wrong = 0
const ok = (n, text) => console.log(`${String(n).padStart(2)}  OK     ${text}`)
const note = (n, text) =>
  console.log(`${String(n).padStart(2)}  NOTE   ${text}`)
const bad = (n, text) => {
  wrong++
  console.log(`${String(n).padStart(2)}  WRONG  ${text}`)
}
const say = (n, isFine, fine, not) => (isFine ? ok(n, fine) : bad(n, not))

const ask = (url, init = {}) =>
  fetch(url, {
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(ANSWER_MS),
    ...init,
  })
const isOurs = (answer) => answer.headers.has("x-trace-id")
/** What the server says to whoever comes without the right secret, its host for example. */
const RUNS = '{"status":"ok","db":"ok"}'
const leftOf = (answer) => Number(answer.headers.get("x-ratelimit-remaining"))
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const hashOf = (code) =>
  `'sha256-${createHash("sha256").update(code).digest("base64")}'`
/** What is missing or different, as names. */
const differs = (headers, wanted) =>
  Object.entries(wanted)
    .filter(([name, value]) => headers.get(name) !== value)
    .map(([name]) => name)

async function checkPage() {
  const answer = await ask(page)
  const html = await answer.text()
  if (answer.status !== 200 || !html.includes('<div id="root">')) {
    const isGuarded = [301, 302, 303, 307, 308, 401, 403].includes(
      answer.status
    )
    bad(
      1,
      isGuarded
        ? `The page answers ${answer.status}: Vercel asks visitors of this address to sign in, or it is not the address of the project.`
        : `This is not the page of Lossify (status ${answer.status}).`
    )
    return false
  }
  ok(1, "The page is there.")

  const missing = differs(answer.headers, {
    ...PAGE_HEADERS,
    "Strict-Transport-Security": HTTPS_ONLY,
    "Content-Security-Policy": FRAMES_POLICY,
  })
  const policy = metaPolicy(inlineScripts(html).map(hashOf), { https: true })
  if (!html.includes(`content="${policy}"`))
    missing.push("the policy in the page")
  say(
    2,
    missing.length === 0,
    "The page has all its protections.",
    `Missing or different: ${missing.join(", ")}. Is this the branch with frontend/vercel.json?`
  )

  const script = /<script type="module"[^>]* src="(\/assets\/[^"]+)"/.exec(
    html
  )?.[1]
  const file = script && (await ask(page + script))
  const gone = await ask(`${page}/assets/none-${Date.now()}.js`)
  say(
    3,
    file?.status === 200 &&
      /immutable/.test(file.headers.get("cache-control") ?? "") &&
      gone.status === 404,
    "Its files are kept by browsers, and a missing one is no page.",
    `Files: ${file?.status}, "${file?.headers.get("cache-control")}"; a missing one: ${gone.status} instead of 404.`
  )

  const join = await ask(`${page}/join/a-code-that-is-none`)
  const card = await join.text()
  say(
    4,
    join.headers.get("x-robots-tag") === "noindex" &&
      card.includes('property="og:title"'),
    card.includes('property="og:image"')
      ? "A link into a club has its card with a picture."
      : "A link into a club has its card, without a picture.",
    "A link into a club has no card."
  )
  return true
}

/** Whether it sleeps, and how the host answers meanwhile: nobody has written that down. */
async function wake(at = page) {
  const began = Date.now()
  const seconds = () => Math.round((Date.now() - began) / 1000)
  const meanwhile = new Set()
  while (Date.now() - began < WAKES_IN_MS) {
    const asked = Date.now()
    const answer = await ask(`${at}/api/health`).catch((error) => error)
    const said =
      answer instanceof Response ? await answer.text().catch(() => "") : ""
    // Without our id it is awake as well, and check 6 says what is wrong.
    if (
      answer instanceof Response &&
      answer.ok &&
      (isOurs(answer) || said === RUNS)
    ) {
      const held = Date.now() - asked
      ok(
        5,
        seconds() < 5
          ? "The server is awake."
          : `The server woke up in ${seconds()} s.`
      )
      if (meanwhile.size > 0)
        note(5, `Meanwhile the hosts answered: ${[...meanwhile].join("; ")}.`)
      else if (held > 5_000)
        note(5, "The hosts held the question until the server was there.")
      return true
    }
    meanwhile.add(
      answer instanceof Response
        ? `${answer.status} ${answer.headers.get("content-type") ?? "without a type"} ${answer.headers.get("x-vercel-error") ?? ""}`.trim()
        : `nothing (${answer.name})`
    )
    if (!hasServer) {
      bad(
        5,
        `The page has no server yet: frontend/vercel.json here still says not-set.invalid (${[...meanwhile].join("; ")}). Put the address of the service at Render there and publish it. Is that done already? Then fetch the newest version with git pull.`
      )
      return false
    }
    await wait(3_000)
  }
  bad(
    5,
    `No answer from the server in ${seconds()} s. The hosts answered: ${[...meanwhile].join("; ")}. Look at its log at Render.`
  )
  return false
}

async function checkServer() {
  const answer = await ask(`${page}/api/auth/config`)
  const config = await answer.json().catch(() => null)
  if (answer.status === 403) {
    bad(
      6,
      "The server refuses the page: ORIGIN_SECRET at Vercel and at Render are not the same, or Vercel has not built again since it was set."
    )
    return
  }
  say(
    6,
    answer.status === 200 && isOurs(answer),
    "The page reaches the server.",
    `The server answers ${answer.status} for /api/auth/config.`
  )
  if (config?.devLogin)
    bad(6, "Sign-in for developers is on. Everybody can come in as anybody.")
  say(
    7,
    /^[\w-]+\.apps\.googleusercontent\.com$/.test(config?.googleClientId ?? ""),
    "Sign-in with Google is set. Whether Google knows this address shows only when somebody signs in.",
    "GOOGLE_CLIENT_ID is missing at Render, or it is not a client ID (it ends with .apps.googleusercontent.com)."
  )

  const leaveFrom = (origin) =>
    ask(`${page}/api/auth/logout`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: "{}",
    })
  const own = await leaveFrom(page)
  const foreign = await leaveFrom("https://example.org")
  say(
    8,
    own.ok && foreign.status === 403,
    "Changes are taken from this page and from no other.",
    own.ok
      ? `A change from another website gets ${foreign.status} instead of 403.`
      : `The server does not take changes from ${page} (${own.status}): APP_ORIGIN at Render has to be exactly this address.`
  )
  say(
    9,
    /^__Host-[^;]+;.*HttpOnly.*Secure/i.test(
      own.headers.getSetCookie().join() || ""
    ),
    "The cookie of the sign-in arrives, and only over https.",
    "The cookie of the sign-in does not arrive as it should."
  )

  const answers = []
  for (let i = 0; i < 3; i++) answers.push(await ask(`${page}/api/health`))
  const ids = answers.map((one) => one.headers.get("x-trace-id"))
  say(
    10,
    new Set(ids).size === ids.length &&
      answers.every(
        (one) => !/HIT|STALE/.test(one.headers.get("x-vercel-cache") ?? "")
      ),
    "Vercel keeps no answer of the server.",
    "Vercel answers from its memory. People would see old data, or that of others: take the page offline until this is right."
  )
  const invented = `203.0.113.${randomInt(1, 255)}`
  const forged = await ask(`${page}/api/health`, {
    headers: {
      "x-forwarded-for": invented,
      "x-real-ip": invented,
      "x-vercel-forwarded-for": invented,
    },
  })
  say(
    11,
    leftOf(forged) < leftOf(answers[2]),
    "Nobody can invent the address they come from.",
    "A visitor can invent the address they come from, so limits for one address do not hold."
  )
}

async function checkDirect() {
  if (!hasServer)
    return bad(
      12,
      "frontend/vercel.json here has no server yet. Give its address as the second one."
    )
  const direct = await ask(`${server}/api/auth/config`)
  say(
    12,
    direct.status === 403 && (await direct.text()) === "",
    "Past the page nobody gets into the server.",
    direct.status === 200
      ? "The server answers everybody under its own address: ORIGIN_SECRET is missing at Render."
      : `Under its own address the server answers ${direct.status} instead of 403. Is ${server} the right one?`
  )
}

/** Whoever has the address in vercel.json gets the cookies of everybody, and the secret. So it is looked at before that. */
async function checkBefore() {
  if (!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(server))
    return bad(12, `${server} is not the address of a service at Render.`)
  if (!(await wake(server))) return
  const direct = await ask(`${server}/api/auth/config`)
  say(
    12,
    direct.status === 403 && (await direct.text()) === "",
    "It answers like Lossify, and lets nobody in who does not come through the page. Its address can go into frontend/vercel.json.",
    direct.status === 200 && isOurs(direct)
      ? "It answers everybody: ORIGIN_SECRET is missing at Render. Do not publish its address before that is right."
      : `It answers ${direct.status} where Lossify answers 403 and nothing else. Do not publish this address: it may belong to somebody else.`
  )
}

try {
  if (isServerOnly) await checkBefore()
  else if (await checkPage()) {
    if (await wake()) {
      await checkServer()
      await checkDirect()
    }
  }
} catch (error) {
  bad(0, `Stopped: ${error.cause?.code ?? error.message}`)
}
console.log(
  wrong === 0
    ? "\nEverything that can be seen from outside is right."
    : `\n${wrong} ${wrong === 1 ? "point is" : "points are"} wrong. deploy/ONLINE.md says for each number what to do.`
)
process.exitCode = wrong === 0 ? 0 : 1
