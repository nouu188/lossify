import { createElement, Fragment, type ReactNode } from "react"

/**
 * Sentences with something in them that is more than text: a bold name, a link. The sentence stays whole and in one
 * place, and each language puts the special part where it belongs.
 */

/** The words in between and what stands between them, as a list. For sentences that a test or another function reads. */
export function pieces<T>(
  words: TemplateStringsArray,
  ...parts: (T | string)[]
): (T | string)[] {
  return words
    .flatMap((word, i) => (i < parts.length ? [word, parts[i]] : [word]))
    .filter((piece) => piece !== "")
}

/** say`Type ${name} to confirm`, where `name` is <b>…</b>. */
export const say = (
  words: TemplateStringsArray,
  ...parts: ReactNode[]
): ReactNode => createElement(Fragment, null, ...pieces(words, ...parts))

/** Puts a few words of the sentence into a link or a <strong>: say`New here? ${link("Start a club")}.` */
export type Wrap = (words: string) => ReactNode

/** For a few words that belong together, such as the name of a part or "19:00–21:00": no line ends inside them. */
export const unbroken = (words: string) =>
  words.replaceAll(" ", "\u00a0").replaceAll("–", "–\u2060")

/** Text with one thing on each line. A line without its value is left out. */
export const lines = (...all: (string | false | null | undefined)[]): string =>
  all.filter(Boolean).join("\n")
