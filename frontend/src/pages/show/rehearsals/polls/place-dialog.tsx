import { useState } from "react"

import { useGetWorkspaceQuery } from "@/app/api/endpoints/workspace"
import { useSession } from "@/app/session/use-session"
import { PendingButton } from "@/components/shared/pending-button"
import { Pills } from "@/components/shared/pills"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LIMITS } from "@/contracts/constants"
import { why } from "@/contracts/problems"
import { useTexts } from "@/texts"

const field = () => document.getElementById("time-place")

/** A rehearsal needs a place by the time it has a time. */
export function PlaceDialog({
  when,
  pending,
  finalFocus,
  onClose,
  onChoose,
}: {
  /** The time that is about to be set. */
  when: string
  pending: boolean
  /** null: back to the button, as always. false: it stays. */
  finalFocus: () => false | null
  onClose: () => void
  onChoose: (place: string) => void
}) {
  const t = useTexts()
  const words = t.shared.poll.place
  const { workspaceId } = useSession()
  const { data: club } = useGetWorkspaceQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  const [place, setPlace] = useState("")
  const [error, setError] = useState<string>()
  const choose = (next: string) => {
    setPlace(next)
    setError(undefined)
  }
  const recent = club?.recentLocations ?? []
  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={words.question}
      description={when}
      finalFocus={finalFocus}
      initialFocus={field}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <PendingButton type="submit" form="time-place-form" pending={pending}>
            {words.action}
          </PendingButton>
        </>
      }
    >
      <form
        id="time-place-form"
        noValidate
        className="grid gap-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          if (place.trim()) onChoose(place.trim())
          else {
            setError(why("rehearsal/no-place"))
            field()?.focus()
          }
        }}
      >
        <Label htmlFor="time-place">{words.place}</Label>
        <Input
          id="time-place"
          value={place}
          maxLength={LIMITS.locationMax}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error && "time-place-error"}
          onChange={(event) => choose(event.target.value)}
        />
        <FieldError id="time-place-error" message={error} />
        {recent.length > 0 && (
          <Pills
            aria-label={words.recent}
            className="flex flex-wrap gap-2 pt-1"
            options={recent.map((name) => ({
              key: name,
              label: name,
              isChosen: place === name,
              onChoose: () => choose(name),
            }))}
          />
        )}
      </form>
    </ResponsiveDialog>
  )
}
