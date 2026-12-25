export interface AnswerBlock {
  kind: "text" | "list"
  lines: string[]
}

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/

/** Groups the lines of an answer into paragraphs and lists. Stray bold marks are dropped. */
export function answerBlocks(text: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = []
  let open = null as AnswerBlock | null
  for (const raw of text.replaceAll("**", "").split("\n")) {
    if (raw.trim() === "") {
      open = null
      continue
    }
    const isItem = BULLET.test(`${raw} `)
    const line = `${raw} `.replace(BULLET, "").trim()
    // A bullet whose words are still on their way.
    if (line === "") continue
    const kind = isItem ? "list" : "text"
    if (open?.kind !== kind) {
      open = { kind, lines: [] }
      blocks.push(open)
    }
    open.lines.push(line)
  }
  return blocks
}
