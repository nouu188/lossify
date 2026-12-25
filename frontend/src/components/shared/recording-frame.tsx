import type { Recording } from "@/contracts/links"
import { PROVIDERS } from "@/lib/providers"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** The provider's own small player. Mount it on the tap that asks to listen, so nothing loads before that. */
export function RecordingFrame({
  recording,
  title,
  className,
}: {
  recording: Recording
  title: string
  className?: string
}) {
  const t = useTexts()
  const provider = PROVIDERS[recording.provider]
  return (
    <iframe
      src={provider.embed(recording)}
      title={t.shared.recordingOn({ song: title, provider: provider.name })}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      className={cn(
        "w-full rounded-lg border-0 bg-muted",
        provider.frame,
        className
      )}
    />
  )
}
