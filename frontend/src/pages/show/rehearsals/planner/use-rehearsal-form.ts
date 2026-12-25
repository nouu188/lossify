import { useEffect, useRef, useState } from "react"
import {
  useForm,
  useWatch,
  type FieldErrors,
  type Resolver,
} from "react-hook-form"

import { toast } from "@/lib/toasts"
import { HOUR, zonedParts } from "@/contracts/logic"
import { discardDraft, readDraft, writeDraft } from "@/hooks/use-draft"
import { whenIdle } from "@/lib/when-idle"
import {
  isPoll,
  type Planned,
} from "@/pages/show/rehearsals/planner/chosen-times"
import { loadChecks } from "@/pages/show/rehearsals/planner/load-checks"
import {
  emptyValues,
  myChanges,
  valuesFromPoll,
  valuesFromRehearsal,
  type RehearsalFormErrors,
  type RehearsalFormField,
  type RehearsalFormValues,
} from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"

interface StoredDraft {
  /** When it was last typed in. */
  at: number
  values: RehearsalFormValues
}

/** Long enough to sign in again. A new rehearsal left alone for longer is an abandoned attempt. */
const RESUME_MS = HOUR

/** The planner's values, their errors, and a draft that survives a reload or a lost session. */
export function useRehearsalForm({
  spaceId,
  rehearsal,
  onlyTimes = false,
  prefillSongIds,
  prefillStart,
  byHour = false,
  again,
  timeZone,
}: {
  spaceId: string
  /** What is being changed. */
  rehearsal: Planned | undefined
  /** Other times for a rehearsal that has one. */
  onlyTimes?: boolean
  /** Already in the lineup, in the order they were asked for. */
  prefillSongIds: string[]
  prefillStart?: number
  /** It was opened to see every hour: that is about the whole show, unless there are songs to begin with. */
  byHour?: boolean
  /** One like the rehearsal that was just planned (`valuesForAnother`). */
  again?: RehearsalFormValues
  timeZone: string
}) {
  const { planner } = useTexts("show")
  /** The version the form starts from; undefined for a new rehearsal. */
  const [base, setBase] = useState(rehearsal)
  const [askedFor] = useState(prefillSongIds)
  const [at] = useState(
    () => prefillStart && zonedParts(prefillStart, timeZone)
  )
  const valuesOf = (of: Planned): RehearsalFormValues => {
    if (isPoll(of)) return valuesFromPoll(of, timeZone)
    const values = valuesFromRehearsal(of, timeZone)
    return onlyTimes ? { ...values, date: "", together: true } : values
  }
  const defaults = base
    ? valuesOf(base)
    : (again ?? {
        ...emptyValues(askedFor, at || undefined),
        fullCast: byHour && askedFor.length === 0,
      })
  // A draft of an older version, or one that started from other songs, another time or another view, is never restored.
  const draftKey = `rehearsal.${spaceId}.${base ? `${base.id}.v${base.version}${onlyTimes ? ".again" : ""}` : ["new", ...(byHour ? ["hours"] : []), ...askedFor, ...(at ? [at.ymd, at.hm] : [])].join(".")}`
  const [restored] = useState(() => {
    const stored = readDraft<StoredDraft>(draftKey)
    return stored && (rehearsal || Date.now() - stored.at < RESUME_MS)
      ? // It may be from before there were all of these fields.
        { ...defaults, ...stored.values }
      : null
  })

  useEffect(() => {
    whenIdle(() => {
      if (navigator.onLine) loadChecks().catch(() => undefined)
    })
  }, [])
  const resolver: Resolver<RehearsalFormValues> = async (values) => {
    const checks = await loadChecks().catch(() => null)
    // The server goes by the same rules. Saving says what is wrong, also when it is the connection.
    if (!checks) return { values, errors: {} }
    const result = values.together
      ? checks.validateTimes(values, rehearsal, {
          now: Date.now(),
          timeZone,
          present:
            rehearsal && !isPoll(rehearsal)
              ? Date.parse(rehearsal.startsAt)
              : undefined,
          onlyTimes,
        })
      : checks.validateRehearsal(values, timeZone)
    if (result.ok) return { values, errors: {} }
    const errors = Object.fromEntries(
      Object.entries(result.errors).map(([field, message]) => [
        field,
        { type: "validate", message },
      ])
    )
    return { values: {}, errors: errors as FieldErrors<RehearsalFormValues> }
  }

  const form = useForm<RehearsalFormValues>({
    resolver,
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: defaults,
  })
  const values = useWatch({ control: form.control }) as RehearsalFormValues
  const { errors, isDirty, isSubmitted } = form.formState

  const [keepDraft, setKeepDraft] = useState(true)
  useEffect(() => {
    if (!keepDraft) return
    // An untouched form keeps nothing, so a plain revisit brings nothing back.
    if (isDirty) writeDraft<StoredDraft>(draftKey, { at: Date.now(), values })
    else discardDraft(draftKey)
  }, [values, isDirty, draftKey, keepDraft])

  const restoredToast = useRef<string | null>(null)
  const clearDraft = () => {
    setKeepDraft(false)
    discardDraft(draftKey)
    if (restoredToast.current) toast.close(restoredToast.current)
  }

  useEffect(() => {
    if (!restored || restoredToast.current) return
    form.reset(restored, { keepDefaultValues: true })
    restoredToast.current = toast.add({
      title: planner.draftKept,
      type: "info",
      timeout: 8000,
      actionProps: {
        children: planner.startOver,
        onClick: () => form.reset(),
      },
    })
  }, [restored, form, planner])
  // On another page "Start over" would do nothing.
  useEffect(
    () => () => {
      if (restoredToast.current) toast.close(restoredToast.current)
      restoredToast.current = null
    },
    []
  )

  const change = (patch: Partial<RehearsalFormValues>) => {
    for (const [field, value] of Object.entries(patch))
      form.setValue(field as RehearsalFormField, value, {
        shouldDirty: true,
        shouldValidate: isSubmitted,
      })
  }

  /** Continues from a version somebody else saved: all of theirs, or theirs with my own changes on top. */
  const continueFrom = (
    newer: Planned,
    keepMine: boolean
  ): RehearsalFormValues => {
    const theirs = valuesOf(newer)
    const mine = keepMine ? myChanges(defaults, form.getValues()) : {}
    discardDraft(draftKey)
    setBase(newer)
    form.reset(theirs)
    change(mine)
    return { ...theirs, ...mine }
  }

  const showErrors = (found: RehearsalFormErrors) => {
    for (const [field, message] of Object.entries(found))
      form.setError(field as RehearsalFormField, { type: "server", message })
  }

  const errorFor = (field: RehearsalFormField) => errors[field]?.message

  return {
    form,
    base,
    valuesOf,
    values,
    isDirty,
    usualStart: defaults.start,
    change,
    continueFrom,
    errorFor,
    showErrors,
    clearDraft,
  }
}

export type RehearsalForm = ReturnType<typeof useRehearsalForm>
/** What every step of the planner needs. */
export type StepProps = Pick<RehearsalForm, "values" | "change" | "errorFor">
