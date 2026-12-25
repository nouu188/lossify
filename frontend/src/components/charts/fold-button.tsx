import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** Opens the rest of a long chart. It stays in place, so the keyboard does not lose its spot. */
export function FoldButton({
  open,
  all,
  onChange,
  className,
}: {
  open: boolean
  /** "Show all 12 shows" */
  all: string
  onChange: (open: boolean) => void
  className?: string
}) {
  const t = useTexts()
  return (
    <Button
      data-print="hide"
      variant="outline"
      size="sm"
      className={cn(
        "mt-5 h-auto min-h-8 max-w-full py-1 whitespace-normal pointer-coarse:min-h-11",
        className
      )}
      aria-expanded={open}
      onClick={() => onChange(!open)}
    >
      {open ? t.shared.chart.fewer : all}
    </Button>
  )
}
