import { createElement, Fragment, isValidElement, type ReactNode } from "react"

import type { OwnTexts } from "@/texts/packs"

/**
 * Proof that no text was left behind in the code. Every text of the catalogue stands in marks: whatever is on the page
 * outside of them comes from somewhere else, so it is data (a name, a title) or it was forgotten.
 */
const OPEN = "⟦"
const CLOSE = "⟧"

const isNode = (value: unknown): value is ReactNode => isValidElement(value)

function mark(value: unknown): unknown {
  if (typeof value === "string") return `${OPEN}${value}${CLOSE}`
  if (isNode(value))
    return createElement(Fragment, null, OPEN, value, CLOSE) as unknown
  if (typeof value === "function")
    return (...args: unknown[]) =>
      mark((value as (...args: unknown[]) => unknown)(...args))
  if (Array.isArray(value)) return value.map(mark)
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(
      Object.entries(value).map(([key, text]) => [key, mark(text)])
    )
  return value
}
export const marked = (texts: OwnTexts) => mark(texts) as OwnTexts

const SAID = ["aria-label", "aria-description", "aria-roledescription", "aria-valuetext", "title", "alt", "placeholder"] // prettier-ignore

/** Every readable text under `root` that stands outside of the marks: what is seen, and what is read out. */
export function unmarked(root: Element): string[] {
  const left: string[] = []
  let depth = 0
  const read = (text: string) => {
    let outside = ""
    for (const char of text) {
      if (char === OPEN) depth++
      else if (char === CLOSE) depth--
      else if (depth === 0) outside += char
      else outside += "\n"
    }
    for (const piece of outside.split("\n"))
      if (/\p{L}{2,}/u.test(piece)) left.push(piece.trim())
  }
  const walk = (node: Node) => {
    if (node instanceof Text) return read(node.data)
    if (!(node instanceof Element) || /^(script|style)$/i.test(node.tagName))
      return
    // An attribute is one text of its own, also in the middle of a marked sentence.
    const around = depth
    for (const name of SAID) {
      depth = 0
      read(node.getAttribute(name) ?? "")
    }
    depth = around
    node.childNodes.forEach(walk)
  }
  walk(root)
  return [...new Set(left)]
}
