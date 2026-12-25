import { useEffect, useEffectEvent, useState } from "react"
import { useNavigate } from "react-router-dom"

import {
  useCreateRehearsalMutation,
  useUpdateRehearsalMutation,
} from "@/app/api/endpoints/rehearsals"
import type {
  CreateRehearsalInput,
  RehearsalDto,
  RehearsalWriteResultDto,
} from "@/contracts/api"
import { notify } from "@/lib/notify"
import { isConflict, type ApiError } from "@/lib/problem"
import type { RehearsalForm } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import {
  serverFormErrors,
  validateRehearsal,
  type RehearsalFormValues,
} from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"

export interface Saved {
  result: RehearsalWriteResultDto
  /** Time or place before the save, when either changed. */
  previous: RehearsalDto["previous"]
}

/** Books or updates the rehearsal, and notices when somebody else changed it meanwhile. */
export function useSaveRehearsal({
  spaceId,
  rehearsal,
  timeZone,
  listHref,
  form: { base, isDirty, continueFrom, clearDraft, showErrors },
}: {
  spaceId: string
  /** The latest version from the server; undefined for a new rehearsal. */
  rehearsal: RehearsalDto | undefined
  timeZone: string
  listHref: string
  form: RehearsalForm
}) {
  const { planner } = useTexts("show")
  const navigate = useNavigate()
  const [create, creating] = useCreateRehearsalMutation()
  const [update, updating] = useUpdateRehearsalMutation()
  const [refusedBy, setRefusedBy] = useState<RehearsalDto | null>(null)
  const [saved, setSaved] = useState<Saved | null>(null)

  const latest =
    refusedBy && rehearsal && refusedBy.version > rehearsal.version
      ? refusedBy
      : rehearsal
  const newer = base && latest && latest.version > base.version ? latest : null

  // Nothing typed yet, so there is nothing to ask.
  const takeNewer = useEffectEvent(() => newer && continueFrom(newer, false))
  useEffect(() => {
    if (newer && !isDirty) takeNewer()
  }, [newer, isDirty])

  /** `onto` is the version the values were made from. */
  const save = async (values: RehearsalFormValues, onto = base) => {
    const checked = validateRehearsal(values, timeZone, onto?.version)
    if (!checked.ok) {
      showErrors(checked.errors)
      return
    }
    try {
      const result =
        onto && "version" in checked
          ? await update({
              sid: spaceId,
              rehearsalId: onto.id,
              body: checked.input,
            }).unwrap()
          : await create({
              sid: spaceId,
              body: checked.input as CreateRehearsalInput,
            }).unwrap()
      clearDraft()
      const now = result.rehearsal
      const moved =
        onto &&
        (now.startsAt !== onto.startsAt ||
          now.endsAt !== onto.endsAt ||
          now.location !== onto.location)
      setSaved({ result, previous: moved ? onto : null })
    } catch (error) {
      const problem = (error as ApiError).problem
      if (problem?.code === "rehearsal/duplicate") {
        clearDraft()
        notify.success(planner.alreadyBooked)
        navigate(listHref)
        return
      }
      if (isConflict(error)) {
        if (problem?.current) setRefusedBy(problem.current as RehearsalDto)
        return
      }
      const fields = serverFormErrors(error)
      if (Object.keys(fields).length > 0) showErrors(fields)
      else
        notify.failed(error, planner.notSaved, {
          retry: () => void save(values, onto),
        })
    }
  }

  return {
    save,
    saved,
    saving: creating.isLoading || updating.isLoading,
    newer: isDirty ? newer : null,
  }
}
