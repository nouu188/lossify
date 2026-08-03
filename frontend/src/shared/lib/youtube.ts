/**
 * Accepts the `watch?v=`, `youtu.be/`, `embed/`, and `shorts/` forms. Returns
 * null for anything else so callers can fall back to a plain link rather than
 * embedding a URL that cannot be framed.
 */
export function youtubeVideoId(url: string | undefined) {
  if (!url) return null

  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, "")

    if (host === "youtu.be") {
      return parsed.pathname.slice(1).split("/")[0] || null
    }

    if (host === "youtube.com" || host === "m.youtube.com") {
      const fromQuery = parsed.searchParams.get("v")
      if (fromQuery) return fromQuery

      const match = parsed.pathname.match(/^\/(?:embed|shorts|v)\/([^/]+)/)
      return match?.[1] ?? null
    }
  } catch {
    return null
  }

  return null
}

/** `4:18`. Returns null when there is no usable duration to show. */
export function formatDuration(totalSeconds: number | undefined) {
  if (!totalSeconds || totalSeconds < 0) return null
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = Math.round(totalSeconds % 60)
  return `${minutes}:${String(seconds).padStart(2, "0")}`
}
