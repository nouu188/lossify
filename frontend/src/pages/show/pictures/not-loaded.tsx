import { Button } from "@/components/ui/button"
import { useTexts } from "@/texts"

/** Under a grid: so many of its pictures did not come. */
export function NotLoaded({
  pictures,
  onRetry,
}: {
  pictures: number
  onRetry: () => void
}) {
  const t = useTexts("pictures")
  if (pictures === 0) return null
  return (
    <div
      role="status"
      className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground"
    >
      <p>{t.pictures.album.notLoaded(pictures)}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        {t.common.retry}
      </Button>
    </div>
  )
}
