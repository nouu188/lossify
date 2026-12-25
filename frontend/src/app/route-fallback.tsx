import { useStartMark } from "@/app/start-mark"
import { LossifyLogo } from "@/components/shared/lossify-logo"
import { useTexts } from "@/texts"

/** Shown while the first page loads. The mark appears only when that takes a while. */
export function RouteFallback() {
  const t = useTexts()
  const delay = useStartMark()
  return (
    <div
      role="status"
      aria-label={t.common.loading}
      className="grid min-h-dvh place-items-center"
    >
      <span
        className="animate-in fill-mode-both fade-in"
        style={{ animationDelay: `${delay}ms` }}
      >
        <LossifyLogo className="size-10" />
      </span>
    </div>
  )
}
