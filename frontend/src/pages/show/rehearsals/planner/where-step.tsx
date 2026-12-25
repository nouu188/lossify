import { FieldError } from "@/components/states/field-error"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { LIMITS } from "@/contracts/constants"
import type { StepProps } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import { useTexts } from "@/texts"

/** Last question: the place, with the ones the club uses, and anything people should know. */
export function WhereStep({
  values,
  change,
  errorFor,
  recentLocations,
}: StepProps & { recentLocations: string[] }) {
  const { where } = useTexts("show").planner
  const error = errorFor("location")
  return (
    <div className="grid gap-5">
      <div className="grid gap-1.5">
        <Label htmlFor="location">{where.place}</Label>
        <Input
          id="location"
          value={values.location}
          maxLength={LIMITS.locationMax}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "location-error" : undefined}
          onChange={(e) => change({ location: e.target.value })}
        />
        <FieldError id="location-error" message={error} />
        {recentLocations.length > 0 && (
          <ul aria-label={where.recent} className="flex flex-wrap gap-2 pt-1">
            {recentLocations.map((place) => (
              <li key={place} className="max-w-full">
                <button
                  type="button"
                  aria-pressed={values.location === place}
                  onClick={() => change({ location: place })}
                  className="min-h-9 max-w-full rounded-full border border-foreground/25 px-3 py-1 text-left text-sm font-medium wrap-anywhere transition-colors duration-(--duration-fast) hover:bg-muted aria-pressed:border-foreground aria-pressed:bg-accent pointer-coarse:min-h-11"
                >
                  {place}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="note">{where.note}</Label>
        <Textarea
          id="note"
          value={values.note}
          maxLength={LIMITS.notesMax}
          placeholder={where.noteExample}
          onChange={(e) => change({ note: e.target.value })}
        />
      </div>
    </div>
  )
}
