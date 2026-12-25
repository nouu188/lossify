import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { RehearsalDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { OPEN_THINGS, type OpenThing } from "@/pages/show/people/people-open"
import { useTexts } from "@/texts"

/** Show admins look for whoever something is missing from. One tap shows only them, another one everybody again. */
export function OpenChips({
  counts,
  toAnswer,
  now,
  picked,
  onPick,
}: {
  counts: Record<OpenThing, number>
  /** The rehearsal "No answer" is about. */
  toAnswer: RehearsalDto | undefined
  now: number
  picked: OpenThing | null
  onPick: (thing: OpenThing | null) => void
}) {
  const t = useTexts("show")
  const { chips } = t.people
  const format = useFormat()
  // A chip that has done its work stays until it is left.
  const shown = OPEN_THINGS.filter(
    (thing) => counts[thing] > 0 || thing === picked
  )
  if (shown.length === 0) return null

  /** What a chip says, and what is read out for it. */
  const wordsOf = (thing: OpenThing): [string, string] => {
    if (thing !== "answer" || !toAnswer) return [chips[thing], chips[thing]]
    const day = format.dayOf(toAnswer.startsAt)
    const isNear = format.daysUntil(toAnswer.startsAt, now) < 7
    return [chips.answerFor({ day, isNear }), chips.answerForSpoken({ day })]
  }
  return (
    <ToggleGroup
      aria-label={chips.label}
      variant="outline"
      size="sm"
      value={picked ? [picked] : []}
      onValueChange={([thing]) => onPick((thing as OpenThing) ?? null)}
      // They wrap: one that is hidden behind the edge of a phone is not found.
      className="flex-wrap"
    >
      {shown.map((thing) => {
        const [seen, spoken] = wordsOf(thing)
        return (
          <ToggleGroupItem
            key={thing}
            value={thing}
            aria-label={`${spoken}, ${t.units.people(counts[thing])}`}
            className="h-auto min-h-8 max-w-full shrink gap-1.5 text-left whitespace-normal"
          >
            {seen}
            <span className="text-muted-foreground">{counts[thing]}</span>
          </ToggleGroupItem>
        )
      })}
    </ToggleGroup>
  )
}
