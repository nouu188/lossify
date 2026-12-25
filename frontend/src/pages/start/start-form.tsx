import { zodResolver } from "@hookform/resolvers/zod"
import { useRef, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { useNavigate } from "react-router-dom"

import { useGetMeQuery } from "@/app/api/endpoints/auth"
import { PendingButton } from "@/components/shared/pending-button"
import { FieldError } from "@/components/states/field-error"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  createWorkspaceSchema,
  type CreateWorkspaceInput,
  type MembershipDto,
} from "@/contracts/api"
import { UNUSED_CLUB_DAYS } from "@/contracts/constants"
import { readDraft, useDraft } from "@/hooks/use-draft"
import { notify } from "@/lib/notify"
import { fieldErrors, isApiError, problemMessage } from "@/lib/problem"
import { TimeZoneField } from "@/pages/start/time-zone-field"
import { deviceTimeZone } from "@/lib/time-zones"
import { markWelcomeSkipped } from "@/pages/welcome/welcome-state"
import { textsNow, useTexts } from "@/texts"

const DRAFT = "start-club"

/** One name, and the zone this device already told. The person lands in their club. */
export function StartForm({
  email,
  startClub,
  started,
}: {
  email: string
  startClub: (input: CreateWorkspaceInput) => Promise<MembershipDto>
  /** The club exists. Its page is on the way. */
  started: boolean
}) {
  const { start: t } = useTexts()
  const navigate = useNavigate()
  const me = useGetMeQuery()
  const [failure, setFailure] = useState<unknown>(null)
  const sending = useRef(false)
  const [saved] = useState(() => readDraft<CreateWorkspaceInput>(DRAFT))
  const form = useForm<CreateWorkspaceInput>({
    resolver: zodResolver(createWorkspaceSchema),
    mode: "onTouched",
    defaultValues: {
      name: saved?.name ?? "",
      timezone: saved?.timezone ?? deviceTimeZone(),
    },
  })
  const { errors, isDirty, isSubmitting } = form.formState
  const values = useWatch({ control: form.control }) as CreateWorkspaceInput
  const draft = useDraft(DRAFT, values, isDirty)

  const start = form.handleSubmit(async (input) => {
    setFailure(null)
    try {
      const club = await startClub(input)
      draft.clear()
      // Their first steps are in the club. The questions about themselves can wait.
      markWelcomeSkipped(club.memberId)
      notify.success(textsNow().start.done({ club: club.workspaceName }))
      navigate("/app/club", { replace: true })
    } catch (error) {
      const { name } = fieldErrors(error)
      if (name) {
        form.setError("name", { message: name }, { shouldFocus: true })
        return
      }
      setFailure(error)
      // Already in a club, or closed by now: the page says what to do instead.
      if (isApiError(error) && [403, 409].includes(Number(error.status)))
        void me.refetch()
    }
  })

  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        // Two presses in a row must not ask twice: the second one would be told that the person is in a club.
        if (sending.current) return
        sending.current = true
        void start(event).finally(() => (sending.current = false))
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="club-name">{t.name}</Label>
        <Input
          id="club-name"
          autoComplete="organization"
          enterKeyHint="go"
          className="h-11 md:pointer-fine:text-base"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? "club-name-error" : undefined}
          {...form.register("name")}
        />
        <FieldError
          id="club-name-error"
          className="text-sm"
          message={errors.name?.message}
        />
      </div>
      <TimeZoneField
        value={values.timezone}
        onChange={(zone) =>
          form.setValue("timezone", zone, { shouldDirty: true })
        }
      />
      {failure !== null && (
        <p role="alert" className="text-destructive-text">
          {problemMessage(failure, t.failed)}
        </p>
      )}
      <div className="grid gap-2">
        <PendingButton
          type="submit"
          size="lg"
          pending={isSubmitting || started}
          pendingLabel={t.starting}
        >
          {t.submit}
        </PendingButton>
        <p className="text-sm wrap-anywhere text-muted-foreground">
          {t.hint({ email, days: UNUSED_CLUB_DAYS })}
        </p>
      </div>
    </form>
  )
}
