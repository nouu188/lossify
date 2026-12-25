/** Only in-app paths may be used as `returnTo`. */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value) return null
  if (!value.startsWith("/")) return null
  if (value.startsWith("//")) return null
  if (
    value === "/app" ||
    value.startsWith("/app/") ||
    value.startsWith("/app?") ||
    value.startsWith("/app#")
  )
    return value
  if (value.startsWith("/join/") || value === "/start") return value
  return null
}
