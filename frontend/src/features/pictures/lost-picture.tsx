import { ExternalLink } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useLearnWhyLost } from "@/features/backstage/use-learn-why-lost"
import { useOnline } from "@/hooks/use-online"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** In the place of a picture that does not load. */
export function LostPicture({
  onRetry,
  link,
  className,
}: {
  onRetry: () => void
  /** Its page in Drive. Missing: a backstage picture. */
  link?: string
  className?: string
}) {
  const t = useTexts("pictures")
  const isOnline = useOnline()
  useLearnWhyLost(!link)
  return (
    <div
      role="alert"
      className={cn("grid justify-items-start gap-3 p-4 text-sm", className)}
    >
      <p className="max-w-prose text-pretty">
        {!isOnline
          ? t.pictures.dock.offline
          : link
            ? t.pictures.dock.failed
            : t.backstageAlbum.failed}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={onRetry}>
          {t.common.retry}
        </Button>
        {link && <DriveButton href={link}>{t.pictures.album.open}</DriveButton>}
      </div>
    </div>
  )
}

export function DriveButton({
  href,
  children,
}: {
  href: string
  children: string
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      nativeButton={false}
      render={<a href={href} target="_blank" rel="noreferrer" />}
    >
      <ExternalLink data-icon="inline-start" aria-hidden="true" />
      {children}
    </Button>
  )
}
