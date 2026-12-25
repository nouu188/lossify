import { useState } from "react"

import { useCreateSectionMutation } from "@/app/api/endpoints/songs"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import { checkSectionName } from "@/pages/show/lineup/section-name"
import { useTexts } from "@/texts"

/** Adds a section at the end of the lineup (show admins). Mounted only while it is open. */
export function AddSectionDialog({
  sid,
  onOpenChange,
}: {
  sid: string
  onOpenChange: (open: boolean) => void
}) {
  const t = useTexts("show")
  const words = t.lineup.section
  const [name, setName] = useState("")
  const [invalid, setInvalid] = useState<string>()
  const [failure, setFailure] = useState<unknown>(null)
  const error =
    failure === null ? invalid : problemMessage(failure, words.notAdded)
  const [createSection, { isLoading }] = useCreateSectionMutation()

  const submit = async () => {
    try {
      const checked = await checkSectionName(name)
      setFailure(null)
      setInvalid(checked.error)
      if (checked.error !== undefined) return
      await createSection({ sid, body: { name: checked.name } }).unwrap()
      notify.success(words.added({ section: checked.name }))
      onOpenChange(false)
    } catch (error) {
      if (!notify.refused(error, words.notAdded)) setFailure(error)
    }
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={onOpenChange}
      title={t.lineup.addSection}
      description={words.why}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <PendingButton
            type="submit"
            form="new-section"
            pending={isLoading}
            pendingLabel={t.common.adding}
          >
            {t.lineup.addSection}
          </PendingButton>
        </>
      }
    >
      <form
        id="new-section"
        className="grid gap-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Label htmlFor="new-section-name">{words.name}</Label>
        <Input
          id="new-section-name"
          autoFocus
          placeholder={words.example}
          value={name}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "new-section-error" : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <FieldError id="new-section-error" message={error} />
      </form>
    </ResponsiveDialog>
  )
}
