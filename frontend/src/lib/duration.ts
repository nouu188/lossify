/** "4:05". For one song or a position in it. */
export function formatLength(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

/** Reads "4:05" back as seconds: null when empty, NaN when it is something else. */
export function parseLength(text: string): number | null {
  if (text.trim() === "") return null
  const match = /^\s*(\d{1,2}):([0-5]\d)\s*$/.exec(text)
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN
}
