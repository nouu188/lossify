import { Pointer } from "lucide-react"
import { useEffect, useState, type ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import { addTap, TAP_PAUSE_MS, tempoOfTaps } from "@/lib/metronome"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** Tap along with a song to find its tempo. Tells the tempo from the second tap on, evened out over the last ones. */
export function TapButton({
  onTap,
  onTempo,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "children"> & {
  /** Every tap, also the first. */
  onTap?: () => void
  onTempo: (tempo: number) => void
}) {
  const t = useTexts("show")
  const [taps, setTaps] = useState<number[]>([])
  useEffect(() => {
    if (taps.length === 0) return
    const timer = window.setTimeout(setTaps, TAP_PAUSE_MS, [])
    return () => window.clearTimeout(timer)
  }, [taps])

  const tap = (at: number) => {
    const all = addTap(taps, at)
    if (all === taps) return
    setTaps(all)
    onTap?.()
    const tempo = tempoOfTaps(all)
    if (tempo !== null) onTempo(tempo)
  }
  return (
    <Button
      type="button"
      {...props}
      // The moment the finger lands counts, not the moment it leaves.
      onPointerDown={(event) => event.button === 0 && tap(event.timeStamp)}
      onClick={(event) => event.detail === 0 && tap(event.timeStamp)}
      // A key held down is one tap.
      onKeyDown={(event) => event.repeat && event.preventDefault()}
      className={cn("touch-manipulation", className)}
    >
      <Pointer data-icon="inline-start" aria-hidden="true" />
      {/* One tap finds nothing yet: without another word the button would seem broken. */}
      {taps.length > 0 ? t.song.tempo.keepTapping : t.song.tempo.tap}
    </Button>
  )
}
