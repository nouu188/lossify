/** Announces a short status (e.g. "Tình Cờ moved to position 3"). */
export function LiveRegion({
  message,
  politeness = "polite",
}: {
  message: string
  politeness?: "polite" | "assertive"
}) {
  return (
    <div role="status" aria-live={politeness} className="sr-only">
      {message}
    </div>
  )
}
