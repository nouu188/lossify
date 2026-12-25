import { Check, Undo2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { KEYS, type Action } from "@/pages/show/pictures/sort/sort-keys"
import { useTexts } from "@/texts"

/**
 * Back and the two answers, always at the same place: under a picture, and under those that were chosen. On a phone that
 * lies on its side they stand one over the other at the right.
 */
export function SortBar({
  back,
  first,
  second,
  isStopped,
}: {
  back: Action
  /** undefined: there is only one way on. */
  first?: Action & { label: string; isGiven?: boolean }
  second: Action & { label: string; isGiven?: boolean }
  /** Something else has to happen first, so the answers look off too. */
  isStopped?: boolean
}) {
  const { sort: t } = useTexts("pictures")
  return (
    <div
      data-stopped={isStopped || undefined}
      // In px, and the words never wider than the half of a narrow phone: with large text they need the room.
      className="group/bar col-span-full grid w-full max-w-lg grid-cols-[56px_minmax(0,1fr)_minmax(0,1fr)] gap-[8px] justify-self-center px-[10px] pt-3 pb-4 lying:flex lying:flex-col-reverse lying:self-center"
    >
      <Button
        variant="outline"
        aria-label={t.page.back}
        aria-keyshortcuts={KEYS.back}
        aria-disabled={back.isOff || undefined}
        onClick={back.isOff ? undefined : back.onPress}
        className="min-h-14 min-w-0 px-0"
      >
        <Undo2 className="size-5" aria-hidden="true" />
        <KeyName>{KEYS.back}</KeyName>
      </Button>
      {first && <Answer {...first} shortcut={KEYS.first} variant="outline" />}
      <Answer
        {...second}
        shortcut={KEYS.second}
        variant="default"
        className={first ? undefined : "col-span-2"}
      />
    </div>
  )
}

function Answer({
  label,
  isGiven,
  isOff,
  onPress,
  shortcut,
  variant,
  className,
}: Action & {
  label: string
  /** What was said about the picture before. */
  isGiven?: boolean
  shortcut: string
  variant: "outline" | "default"
  className?: string
}) {
  return (
    <Button
      variant={variant}
      size="lg"
      aria-pressed={isGiven}
      aria-keyshortcuts={shortcut}
      aria-disabled={isOff || undefined}
      onClick={isOff ? undefined : onPress}
      // Off only for a moment as a rule, so it does not blink.
      className={cn(
        "relative min-h-14 min-w-0 px-[4px] text-[min(1rem,7.5vw)] aria-disabled:opacity-100 group-data-stopped/bar:aria-disabled:opacity-50",
        className
      )}
    >
      {isGiven && (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 right-2.5 grid size-[22px] place-items-center rounded-full bg-foreground text-background"
        >
          <Check className="size-[14px]" />
        </span>
      )}
      {label}
      <KeyName>{shortcut}</KeyName>
    </Button>
  )
}

/** Only where there is a keyboard, as a rule. */
const KeyName = ({ children }: { children: string }) => (
  <kbd
    aria-hidden="true"
    className="hidden font-sans text-xs uppercase opacity-65 md:pointer-fine:inline"
  >
    {children}
  </kbd>
)
