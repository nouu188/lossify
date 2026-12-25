import { Pills } from "@/components/shared/pills"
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
  isOptional = false,
  recentLocations,
}: StepProps & {
  /** While the time is being chosen the place may still be open. */
  isOptional?: boolean
  recentLocations: string[]
}) {
  const { planner, polls } = useTexts("show")
  const { where } = planner
  const error = errorFor("location")
  return (
    <div className="grid gap-5">
      <div className="grid gap-1.5">
        <Label htmlFor="location">
          {isOptional ? polls.planner.place : where.place}
        </Label>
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
          <Pills
            aria-label={where.recent}
            className="flex flex-wrap gap-2 pt-1"
            options={recentLocations.map((place) => ({
              key: place,
              label: place,
              isChosen: values.location === place,
              onChoose: () => change({ location: place }),
            }))}
          />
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
