import { LossifyLogo } from "@/components/shared/lossify-logo"
import { useTexts } from "@/texts"

/** Shown while the first page's code loads. The mark appears only when that takes a while. */
export function RouteFallback() {
  const t = useTexts()
  return (
    <div
      role="status"
      aria-label={t.common.loading}
      className="grid min-h-dvh place-items-center"
    >
      <span className="animate-in delay-400 fill-mode-both fade-in">
        <LossifyLogo className="size-10" />
      </span>
    </div>
  )
}
