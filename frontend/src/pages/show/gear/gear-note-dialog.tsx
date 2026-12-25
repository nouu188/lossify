import { useState } from "react"

import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { GearThingDto } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import type { GearActions } from "@/pages/show/gear/use-gear"
import { useTexts } from "@/texts"

/** What else belongs to a thing: how many, with what, who from outside brings it. Mounted only while it is open. */
export function GearNoteDialog({
  thing,
  setNote,
  onClose,
}: {
  thing: GearThingDto
  setNote: GearActions["setNote"]
  onClose: () => void
}) {
  const t = useTexts("show")
  const words = t.gear.note
  const [note, setText] = useState(thing.note)
  const [failure, setFailure] = useState<unknown>(null)
  const [isSaving, setIsSaving] = useState(false)

  const submit = async () => {
    if (note.trim() === thing.note) return onClose()
    setFailure(null)
    setIsSaving(true)
    try {
      await setNote(thing, note.trim())
      onClose()
    } catch (error) {
      if (notify.refused(error, t.gear.failed.other)) return onClose()
      setFailure(error)
      setIsSaving(false)
    }
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={words.title({ thing: thing.name })}
      description={words.whoSees}
      footer={
        <div className="dialog-buttons w-full">
          <Button variant="outline" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <PendingButton type="submit" form="gear-note" pending={isSaving}>
            {t.common.save}
          </PendingButton>
        </div>
      }
    >
      <form
        id="gear-note"
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!isSaving) void submit()
        }}
      >
        <Label htmlFor="gear-note-text">{words.label}</Label>
        <Input
          id="gear-note-text"
          autoFocus
          value={note}
          maxLength={LIMITS.gearNoteMax}
          autoComplete="off"
          placeholder={words.example}
          aria-invalid={failure ? true : undefined}
          aria-describedby={failure ? "gear-note-error" : undefined}
          onChange={(event) => setText(event.target.value)}
        />
        <div role="alert">
          <FieldError
            id="gear-note-error"
            message={
              failure === null
                ? undefined
                : problemMessage(failure, t.gear.failed.other)
            }
          />
        </div>
      </form>
    </ResponsiveDialog>
  )
}
