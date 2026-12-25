import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { useUpdateWorkspaceMutation } from "@/app/api/endpoints/workspace"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LIMITS } from "@/contracts/constants"
import { notify } from "@/lib/notify"
import { fieldErrors, problemMessage } from "@/lib/problem"
import { useTexts } from "@/texts"

const FORM_ID = "club-name-form"

const nameSchema = z.object({
  name: z.string().trim().min(1).max(LIMITS.nameMax),
})

/** Mounted only while open, so it always starts from the current name. */
export function RenameClubDialog({
  wid,
  current,
  onClose,
}: {
  wid: string
  current: string
  onClose: () => void
}) {
  const { common, settings } = useTexts("club")
  const t = settings.rename
  const [updateWorkspace, { isLoading }] = useUpdateWorkspaceMutation()
  const form = useForm<z.infer<typeof nameSchema>>({
    resolver: zodResolver(nameSchema),
    mode: "onTouched",
    defaultValues: { name: current },
  })
  const [failure, setFailure] = useState<unknown>()
  const wrong = form.formState.errors.name?.type
  const error = failure
    ? (fieldErrors(failure).name ?? problemMessage(failure, t.failed))
    : wrong &&
      (wrong === "too_small" ? t.missing : t.tooLong({ max: LIMITS.nameMax }))

  const save = form.handleSubmit(async ({ name }) => {
    if (name === current) return onClose()
    try {
      await updateWorkspace({ wid, body: { name } }).unwrap()
      notify.success(t.done)
      onClose()
    } catch (error) {
      if (!notify.refused(error, t.failed)) setFailure(error)
    }
  })

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t.title}
      description={t.text}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {common.cancel}
          </Button>
          <PendingButton type="submit" form={FORM_ID} pending={isLoading}>
            {t.save}
          </PendingButton>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        className="grid gap-1.5 p-1"
        onSubmit={(event) => void save(event)}
      >
        <Label htmlFor="club-name">{settings.name}</Label>
        <Input
          id="club-name"
          autoComplete="organization"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "club-name-error" : undefined}
          {...form.register("name", { onChange: () => setFailure(undefined) })}
        />
        <FieldError id="club-name-error" message={error} />
      </form>
    </ResponsiveDialog>
  )
}
