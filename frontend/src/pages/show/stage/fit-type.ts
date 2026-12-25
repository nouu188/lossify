/** Widths in em of the poster type's capitals, rounded up. Accents do not make a letter wider, except the horn. */
function charWidth(char: string): number {
  const letter = char.normalize("NFD")[0]
  if (/[mw]/i.test(letter)) return 0.76
  if (/[ogq]/i.test(letter)) return 0.63
  if (/[i1 .,:;'!()|]/i.test(letter)) return 0.3
  if (/[celst]/i.test(letter)) return 0.5
  return 0.58
}

const textWidth = (text: string) =>
  [...text].reduce((sum, char) => sum + charWidth(char), 0)

/** The narrowest column, in em, that holds the words in `lines` lines. */
function columnWidth(words: number[], lines: number): number {
  const space = charWidth(" ")
  const linesAt = (width: number) => {
    let count = 1
    let used = 0
    for (const word of words) {
      if (used > 0 && used + space + word > width) {
        count++
        used = word
      } else used += (used > 0 ? space : 0) + word
    }
    return count
  }
  let width = Math.max(...words)
  while (linesAt(width) > lines) width += 0.25
  return width
}

/**
 * The largest font size at which a text fits a box `var(--w)` wide and `var(--h)` high, as CSS: the browser keeps it
 * right when the phone turns, without measuring anything.
 */
export function fitType(
  text: string,
  { maxLines, lineHeight }: { maxLines: number; lineHeight: number }
): string {
  const words = text.trim().split(/\s+/).map(textWidth)
  const sizes = Array.from(
    { length: Math.min(maxLines, words.length) },
    (_, i) => {
      const byWidth = `var(--w) / ${columnWidth(words, i + 1).toFixed(2)}`
      const byHeight = `var(--h) / ${((i + 1) * lineHeight).toFixed(2)}`
      return `min(${byWidth}, ${byHeight})`
    }
  )
  return `max(${sizes.join(", ")})`
}

/** Widths in em of a key in the text face, with its drawn sharps and flats. */
const keyWidth = (key: string) =>
  [...key].reduce(
    (sum, char, i) =>
      sum + (char === "m" ? 1 : i === 1 && /[#♯b♭]/.test(char) ? 0.45 : 0.82),
    0
  )

/** The same for a key, or two with an arrow between them, on one line. */
export function fitKey(tone: string, toneChange: string | null): string {
  const width = keyWidth(tone) + (toneChange ? 1.2 + keyWidth(toneChange) : 0)
  return `min(var(--w) / ${width.toFixed(2)}, var(--k))`
}
