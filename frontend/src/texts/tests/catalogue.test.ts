import { describe, expect, it } from "vitest"

import { PROBLEM_WORDS } from "@/contracts/problem-words"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"
import { GOOGLE_WORDS } from "@/texts/google-words"

type Leaf = string | string[] | ((...args: never[]) => unknown)
/** "club.history.left" → its text, for every text of a language. */
function leaves(node: object, path = ""): [string, Leaf][] {
  return Object.entries(node).flatMap(([key, value]) => {
    const here = path ? `${path}.${key}` : key
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? leaves(value, here)
      : [[here, value as Leaf] as [string, Leaf]]
  })
}
const both = leaves(en).map(
  ([path, english], i) => [path, english, leaves(vi)[i]] as const
)
/** What people read, also inside of functions. */
const written = (text: Leaf) =>
  typeof text === "function"
    ? [...text.toString().matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/gs)]
        .map((match) => match[2])
        .join(" ")
    : String(text)

/** One of these words, not a part of another one: \\b knows only English letters. */
const whole = (words: string) =>
  new RegExp(`(?<!\\p{L})(${words})(?!\\p{L})`, "iu")

describe("the two languages", () => {
  // TypeScript asks for every text. These are the mistakes that it lets through.
  it("have the same texts in the same order, so that they can be read side by side", () => {
    expect(leaves(vi).map(([path]) => path)).toEqual(
      leaves(en).map(([path]) => path)
    )
  })

  it("leave nothing empty", () => {
    const empty = [...leaves(en), ...leaves(vi)].filter(
      ([, text]) => typeof text === "string" && !text.trim()
    )
    expect(empty).toEqual([])
  })

  it("use the same values: a name that one language forgets is a sentence with a hole", () => {
    // TypeScript lets a function take fewer values than it is given. `_` in front says that it is meant.
    const names = (text: Leaf) =>
      typeof text === "function" ? text.length : -1
    expect(
      both.filter(([, english, [, other]]) => names(english) !== names(other))
    ).toEqual([])
  })

  it("write letters in one way (NFC), so that search and comparison work", () => {
    const odd = leaves(vi).filter(
      ([, text]) => written(text) !== written(text).normalize("NFC")
    )
    expect(odd.map(([path]) => path)).toEqual([])
  })

  it("follow the rules of WORDING.md that a machine can check", () => {
    const REFUSED: [RegExp, string][] = [
      [/!/, "exclamation mark"],
      [/[\u2600-\u27bf]|\p{Extended_Pictographic}/u, "emoji"],
      [/ — |\.\.\./, "long dash or three dots"],
      [
        whole("vui lòng|rất tiếc|xin lỗi|thành công|thất bại|có chắc|bất kỳ"),
        "office words",
      ],
      [whole("hãy|bởi|ai đó"), "a word the sentence stands without"],
      [whole("nha|nè|nhen|hông|ui|ạ"), "slang, or a voice of its own"],
      [
        whole("còn chờ|cần có mặt|được gọi|phiên|địa chỉ|gắn cờ"),
        "words that WORDING.md replaces",
      ],
      [/(các|những) \d/i, "plural word next to a number"],
      [whole("hát hay"), "“sings well”, where “sings or” is meant"],
      [/, (và|hoặc) \$?\{?names/i, "comma before và"],
      [/\u00d0/, "wrong letter for Đ"],
      [
        whole("xoá|khoá|hoà|thoả|toả|huỷ|tuỳ|thuỷ"),
        "tone mark in the other style",
      ],
    ]
    // Google's own buttons are called what Google calls them.
    const ours = (text: Leaf) =>
      Object.values(GOOGLE_WORDS.vi).reduce(
        (rest, theirs) => rest.replaceAll(theirs, ""),
        written(text)
      )
    const broken = leaves(vi).flatMap(([path, text]) =>
      REFUSED.filter(([pattern]) => pattern.test(ours(text))).map(
        ([, what]) => `${path}: ${what}`
      )
    )
    expect(broken).toEqual([])
  })

  it("name what comes first without “trước” at the end, which reads as “the one before”", () => {
    const sentences = leaves(vi.core.problems).flatMap(([path, text]) =>
      written(text)
        .split(/(?<=\.)\s/)
        .map((sentence) => [path, sentence])
    )
    expect(sentences.length).toBeGreaterThan(100)
    expect(
      sentences.filter(
        ([, sentence]) =>
          /(?<!tin nhắn) trước\.?$/.test(sentence) && !/cần/.test(sentence)
      )
    ).toEqual([])
  })

  it("say nhé only in messages for a group chat", () => {
    const said = leaves(vi).filter(
      ([path, text]) =>
        !path.startsWith("core.copied.") && whole("nhé").test(written(text))
    )
    expect(said.map(([path]) => path)).toEqual([])
  })

  it("keep “ai” (who) out of poster type, whose capitals make it AI", () => {
    const { needs, home, start, welcome } = vi.core
    const headings = [
      ...leaves(vi.club.charts).filter(([path]) =>
        /(^|\.)(headline|title)$/.test(path)
      ),
      ...leaves({ needs, home, start, welcome }).filter(([path]) =>
        /title$/i.test(path)
      ),
      ...leaves(vi.ai.about).filter(([path]) => /title$/i.test(path)),
    ]
    expect(headings.length).toBeGreaterThan(20)
    expect(
      headings
        .filter(([, text]) => /(?<!\p{L})[Aa]i(?!\p{L})/u.test(written(text)))
        .map(([path]) => path)
    ).toEqual([])
  })

  it("answer every reason of the server", () => {
    expect(Object.keys(vi.core.problems)).toEqual(Object.keys(PROBLEM_WORDS))
  })
})
