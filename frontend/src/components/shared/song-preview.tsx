import { ExternalLink, Play, X } from "lucide-react"
import { useState } from "react"

import { SpectrumRail } from "@/components/shared/spectrum-rail"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { formatDuration, youtubeVideoId } from "@/shared/lib/youtube"

/**
 * Song reference audio, loaded only after an explicit play as DESIGN.md
 * requires: nothing reaches the network and no audio can start until the
 * listener asks for it.
 *
 * Playback is YouTube's own player rather than a custom transport. A hand-built
 * progress bar would drift out of sync the moment somebody scrubbed or paused
 * inside the iframe, and a wrong position is worse than none.
 */
export function SongPreview({
  title,
  artist,
  youtubeUrl,
  durationSeconds,
  accentColor,
  className,
}: {
  title: string
  artist?: string
  youtubeUrl?: string
  durationSeconds?: number
  /** Usually the song's spectrum color, so the preview matches its calendar badge. */
  accentColor?: string
  className?: string
}) {
  const [isPlaying, setIsPlaying] = useState(false)
  const videoId = youtubeVideoId(youtubeUrl)
  const duration = formatDuration(durationSeconds)

  if (!videoId) {
    return (
      <div
        className={cn(
          "rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground",
          className
        )}
      >
        No source link yet.{" "}
        {youtubeUrl && (
          <a
            href={youtubeUrl}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline-offset-4 hover:underline"
          >
            Open the saved link
          </a>
        )}
      </div>
    )
  }

  return (
    <div
      className={cn("overflow-hidden rounded-lg border", className)}
      style={
        accentColor
          ? ({ "--preview-accent": accentColor } as React.CSSProperties)
          : undefined
      }
    >
      <SpectrumRail color={accentColor} bars={28} />
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {isPlaying && <span className="live-dot size-2" aria-hidden="true" />}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {[artist, duration].filter(Boolean).join(" · ") ||
                "Reference track"}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isPlaying ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsPlaying(false)}
            >
              <X data-icon="inline-start" />
              Stop preview
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={() => setIsPlaying(true)}>
              <Play data-icon="inline-start" />
              Play preview
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Open ${title} on YouTube`}
            render={<a href={youtubeUrl} target="_blank" rel="noreferrer" />}
          >
            <ExternalLink />
          </Button>
        </div>
      </div>
      {isPlaying && (
        <div className="aspect-video w-full border-t bg-black">
          <iframe
            className="size-full"
            // autoplay is safe here: this iframe only mounts from a click.
            src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
            title={`${title} preview`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        </div>
      )}
    </div>
  )
}
