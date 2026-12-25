import { describe, expect, it } from "vitest"

import type { ProblemDto } from "@/contracts/api"
import { PROBLEM_WORDS } from "@/contracts/problem-words"
import {
  because,
  type ProblemReason,
  type ProblemWords,
} from "@/contracts/problems"
import { inVietnamese, vi } from "@/test/languages"
import { en } from "@/test/setup-texts"
import { languageNow } from "@/texts"
import { failedBecause } from "@/lib/failed-because"
import {
  type ApiError,
  fieldErrors,
  fieldMessage,
  isBecause,
  isConflict,
  isDuplicate,
  isRefusal,
  mayWorkLater,
  notTheirConnection,
  problemMessage,
} from "@/lib/problem"

function apiError(
  status: number,
  problem: Partial<ProblemDto> | null,
  offline = false
): ApiError {
  return {
    status,
    offline,
    problem: problem
      ? ({
          type: "about:blank",
          title: "t",
          status,
          code: "internal",
          ...problem,
        } as ProblemDto)
      : null,
  }
}

describe("fieldErrors", () => {
  it("strips the body prefix from field paths", () => {
    const error = apiError(422, {
      code: "validation/failed",
      errors: [
        { path: "body.endsAt", message: "The end must be after the start" },
        { path: "body.parts.2.name", message: "Enter a part name" },
      ],
    })
    expect(fieldErrors(error)).toEqual({
      endsAt: "The end must be after the start",
      "parts.2.name": "Enter a part name",
    })
  })

  it("returns an empty object without field errors", () => {
    expect(fieldErrors(apiError(500, null))).toEqual({})
  })
})

describe("problemMessage", () => {
  it("maps offline failures to the offline copy", () => {
    const error: ApiError = {
      status: "FETCH_ERROR",
      problem: null,
      offline: true,
    }
    expect(problemMessage(error, "Fallback")).toBe(
      "You're offline. Try again when you're connected."
    )
  })

  it("says why in the words for the server's reason", () => {
    expect(
      problemMessage(
        apiError(409, {
          code: "workspace/last-admin",
          ...because("club/last-admin"),
        }),
        "Fallback"
      )
    ).toBe("You're the only club admin. Make someone else a club admin first.")
  })

  it("names who proposed a song only while it is an idea", () => {
    const duplicate = (inLineup: boolean) =>
      apiError(409, {
        code: "song/duplicate",
        ...because("song/exists", {
          title: "Tình Cờ",
          inLineup,
          proposedBy: "Minh",
        }),
      })
    expect(problemMessage(duplicate(false), "Fallback")).toBe(
      "“Tình Cờ” is already in Ideas, suggested by Minh."
    )
    expect(problemMessage(duplicate(true), "Fallback")).toBe(
      "“Tình Cờ” is already in the setlist."
    )
  })

  it("passes on the server's own sentence when there is no reason, else the fallback", () => {
    const detail =
      "This email is linked to a different Google account. Ask a club admin."
    expect(
      problemMessage(
        apiError(401, { code: "auth/invalid-credential", detail }),
        "Fallback"
      )
    ).toBe(detail)
    expect(problemMessage(apiError(500, null), "Fallback")).toBe("Fallback")
  })
})

/** Values as the server sends them. TypeScript asks for those of every new reason. */
type WithValues = {
  [
    R in ProblemReason as ProblemWords[R] extends string ? never : R
  ]: ProblemWords[R] extends (values: infer V) => string ? V : never
}
const max = 1200
const VALUES: WithValues = {
  "too-many-tries": { wait: 59 },
  "database-away": { maybeSaved: true },
  "club/max-people": { max },
  "club/max-invited": { max },
  "club/max-shows": { max },
  "request/club-busy": { max },
  "request/max-open": { max },
  "show/same-name": { name: "Đêm nhạc" },
  "show/own-parts": { name: "An" },
  "song/exists": { title: "Tình Cờ", inLineup: false, proposedBy: null },
  "song/max": { max },
  "section/same-name": { name: "Mở màn" },
  "section/not-empty": { name: "Mở màn", count: 3 },
  "section/max": { max },
  "backstage/max-day": { max },
  "backstage/max": { max },
  "backstage/max-kept": { max },
  "backstage/max-deleted": { max },
  "pictures/large-paused": { from: "2027-01-01" },
  "pictures/paused": { from: "2027-01-01" },
  "picture/max": { max },
  "album/max": { max },
  "picture/many-hidden": { max },
  "rehearsal/max": { max },
  "poll/max-times": { max: 6 },
  "poll/own-word": { name: "An" },
  "poll/max": { max: 20 },
  "free-time/max": { max },
  "gear/on-list": { thing: "Cajon" },
  "gear/gone": { thing: "Cajon" },
  "gear/taken": { name: "An", thing: "Cajon" },
  "gear/there": { thing: "Cajon" },
  "gear/not-asked": { thing: "Cajon" },
  "gear/not-theirs": { thing: "Cajon" },
  "gear/not-yet": { thing: "Cajon" },
  "gear/max": { max },
  "gear/max-people": { max },
  "ai/max-today": { max },
  "ai/share": { from: "2027-01-01" },
  "ai/expired": { wait: 15 },
  "field/missing": { field: "venue" },
  "field/too-long": { field: "venue", max },
  "link/too-long": { max },
  "email/max": { max },
  "part/max": { max },
  "marker/max": { max },
  "person/max": { max },
  "tempo/range": { min: 30, max: 260 },
  "search/short": { min: 2 },
  "rehearsal/max-songs": { max },
  "rehearsal/too-long": { max: 12 },
  "free-time/too-long": { max: 16 },
  "message/too-long": { max },
}

describe("failedBecause", () => {
  const WHAT = "Couldn't remove Bass from 3 songs."
  it("says first what did not work, then why", () => {
    expect(failedBecause(WHAT, apiError(0, null, true))).toBe(
      `${WHAT} You're offline. Try again when you're connected.`
    )
    const tooLate = apiError(404, { reason: "too-late-to-undo" })
    expect(failedBecause(WHAT, tooLate)).toBe(
      `${WHAT} ${en.core.problems["too-late-to-undo"]}`
    )
  })
  it("says only what, when the reason says nothing new", () => {
    for (const error of [
      apiError(500, null),
      apiError(404, null),
      apiError(409, {
        code: "conflict/stale-version",
        reason: "changed-meanwhile",
      }),
      new Error("bug"),
    ])
      expect(failedBecause(WHAT, error)).toBe(WHAT)
  })
})

describe("every reason of the server", () => {
  const reasons = Object.keys(PROBLEM_WORDS) as ProblemReason[]
  const refusals = reasons.map((reason) => {
    const { [reason as keyof WithValues]: values } = VALUES
    const why = { reason, ...(values && { values }) }
    return {
      reason,
      // A toast or a notice, with the English sentence that the server adds for logs.
      error: apiError(409, { ...why, detail: "English for the log." }),
      // Under a field.
      field: apiError(422, {
        ...because("check-fields"),
        errors: [{ path: "body.x", message: "English for the log", ...why }],
      }),
    }
  })
  const said = () =>
    refusals.map(({ reason, error, field }) => ({
      reason,
      toast: problemMessage(error, "fallback"),
      field: fieldMessage(
        languageNow() === "vi" ? vi.core : en.core,
        fieldErrors(field).x
      ),
    }))
  /** A sentence with a hole in it, or no sentence at all. */
  const BROKEN = /undefined|null|NaN|\[object|[{}$]|^fallback$|^$|for the log/
  /** "club/max-people", "not-found" */
  const RAW = /^[a-z]+([-/][a-z]+)+$|"reason"/

  it("is a sentence in English", () => {
    for (const { reason, toast, field } of said()) {
      expect(field, reason).toBe(toast)
      expect(toast, reason).not.toMatch(BROKEN)
      expect(toast, reason).not.toMatch(RAW)
      expect(toast, reason).toMatch(/^['“A-Z]/)
    }
  })

  it("is a Vietnamese one for whoever reads Vietnamese", async () => {
    const english = said()
    await inVietnamese()
    said().forEach(({ reason, toast, field }, i) => {
      expect(field, reason).toBe(toast)
      expect(toast, reason).not.toMatch(BROKEN)
      expect(toast, reason).not.toMatch(RAW)
      expect(toast, reason).not.toBe(english[i].toast)
      // No English sentence has these letters outside of a name, and hardly a Vietnamese one is without them.
      expect(toast, reason).toMatch(
        /[ạảãàáăằắặẳẵâầấậẩẫđèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹ]/i
      )
      expect(toast, reason).not.toMatch(
        /\b(the|this|you|your|is|are|can|again|club|show|song|rehearsal|must|enter|choose)\b/i
      )
    })
  })

  it("is never the English of the server where the page does not know the reason", async () => {
    await inVietnamese()
    const newer = { reason: "from/tomorrow" as ProblemReason }
    const detail = "English for the log."
    expect(
      problemMessage(apiError(409, { ...newer, detail }), "Chưa lưu")
    ).toBe("Chưa lưu")
    expect(problemMessage(apiError(409, { detail }), "Chưa lưu")).toBe(
      "Chưa lưu"
    )
    const under = apiError(422, {
      errors: [{ path: "body.x", message: detail, ...newer }],
    })
    expect(fieldMessage(vi.core, fieldErrors(under).x)).toBe(
      "Kiểm tra lại ô này"
    )
  })

  it("counts, and names a day, a limit and a person the Vietnamese way", async () => {
    await inVietnamese()
    const say = (why: ReturnType<typeof because>) =>
      problemMessage(apiError(409, why), "")
    expect(say(because("club/max-shows", { max }))).toBe(
      "Một câu lạc bộ có tối đa 1.200 chương trình. Xóa một chương trình cũ rồi thử lại."
    )
    expect(
      say(because("section/not-empty", { name: "Mở màn", count: 1 }))
    ).toBe("“Mở màn” còn 1 bài. Chuyển hoặc bỏ bài đó rồi thử lại.")
    expect(say(because("ai/share", { from: "2027-01-01" }))).toMatch(
      /từ ngày 1\/1\.$/
    )
    const song = { title: "Tình Cờ", inLineup: false, proposedBy: "Minh" }
    expect(say(because("song/exists", song))).toBe(
      "Minh đã đề xuất “Tình Cờ” rồi."
    )
    expect(say(because("song/exists", { ...song, inLineup: true }))).toBe(
      "“Tình Cờ” đã có trong setlist."
    )
  })
})

describe("problem predicates", () => {
  it("recognises conflicts, duplicates and rate limits", () => {
    expect(isConflict(apiError(409, { code: "conflict/stale-version" }))).toBe(
      true
    )
    expect(isConflict(apiError(409, { code: "song/duplicate" }))).toBe(false)
    expect(isDuplicate(apiError(409, { code: "rehearsal/duplicate" }))).toBe(
      true
    )
    expect(isDuplicate(apiError(409, { code: "section/not-empty" }))).toBe(
      false
    )
    expect(
      problemMessage(
        { status: 429, problem: null, offline: false, retryAfter: 12 },
        "x"
      )
    ).toBe("Too many attempts. Try again in 12 seconds.")
    expect(
      problemMessage(
        { status: 429, problem: null, offline: false, retryAfter: 3541 },
        "x"
      )
    ).toBe("Too many attempts. Try again in 60 minutes.")
  })

  it("tells a no to the reader from a thing that is gone", () => {
    const notHere = apiError(404, { reason: "rehearsal/not-here" })
    expect(isBecause(notHere, "person/not-here", "rehearsal/not-here")).toBe(
      true
    )
    expect(isBecause(notHere, "person/not-here")).toBe(false)
    expect(isRefusal(notHere)).toBe(false)
    expect(isRefusal(apiError(404, { reason: "not-found" }))).toBe(true)
    expect(isRefusal(apiError(404, null))).toBe(true)
    expect(isRefusal(apiError(403, { reason: "show/over" }))).toBe(true)
    expect(isRefusal(apiError(409, null))).toBe(false)
  })

  it("knows what may work in a moment: no signal, a fault, too many tries, but not a refusal", () => {
    const noSignal = { ...apiError(0, null, true), status: "FETCH_ERROR" }
    for (const error of [noSignal, apiError(500, null), apiError(429, null)])
      expect(mayWorkLater(error)).toBe(true)
    for (const status of [400, 403, 404, 409, 422])
      expect(mayWorkLater(apiError(status, {})), `${status}`).toBe(false)
  })

  it("offers no second try for what stays so for days", () => {
    const away = because("database-away", { maybeSaved: false })
    expect(mayWorkLater(apiError(503, { ...away }))).toBe(true)
    for (const why of [
      because("database-full"),
      because("pictures/large-paused", { from: "2027-01-01" }),
      because("pictures/paused", { from: "2027-01-01" }),
    ])
      expect(mayWorkLater(apiError(503, { ...why })), why.reason).toBe(false)
  })

  it("lets the server say how long a limit lasts", () => {
    const refused = apiError(429, {
      code: "rate-limited",
      ...because("too-many-tries", { wait: 60 }),
    })
    expect(problemMessage({ ...refused, retryAfter: 3600 }, "x")).toBe(
      "Too many attempts. Try again in 60 minutes."
    )
  })
})

it("blames the connection only where it can be the connection", () => {
  const fault = /^The Lossify server has a fault\. It isn't your connection\./
  // The host in front without the right secret, and an address where nobody is.
  for (const status of [403, 404, 500])
    expect(notTheirConnection(apiError(status, null))).toMatch(fault)
  const page = { ...apiError(0, null), status: "PARSING_ERROR" as const }
  expect(notTheirConnection(page)).toMatch(fault)
  expect(
    notTheirConnection(apiError(503, { reason: "database-full" }))
  ).toMatch(/free plan of the database is used up/)
  const nobody = { ...apiError(0, null, true), status: "FETCH_ERROR" as const }
  expect(notTheirConnection(nobody)).toBeUndefined()
  expect(notTheirConnection(undefined)).toBeUndefined()
  inVietnamese()
  expect(notTheirConnection(apiError(403, null))).toMatch(
    /^Máy chủ Lossify đang bị lỗi, không phải do mạng của bạn\./
  )
})
