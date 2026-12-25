import { useEffect, useEffectEvent, useState } from "react"
import { useNavigate } from "react-router-dom"

import {
  useChooseAgainMutation,
  useStartPollMutation,
  useUpdatePollMutation,
} from "@/app/api/endpoints/rehearsal-polls"
import {
  useCreateRehearsalMutation,
  useUpdateRehearsalMutation,
} from "@/app/api/endpoints/rehearsals"
import type {
  CreateRehearsalInput,
  RehearsalDto,
  RehearsalPollDto,
  RehearsalWriteResultDto,
} from "@/contracts/api"
import { notify } from "@/lib/notify"
import { isConflict, type ApiError } from "@/lib/problem"
import {
  isPoll,
  type Planned,
} from "@/pages/show/rehearsals/planner/chosen-times"
import { loadChecks } from "@/pages/show/rehearsals/planner/load-checks"
import type { RehearsalForm } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import {
  serverFormErrors,
  type RehearsalFormValues,
} from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"

export interface Saved {
  result: RehearsalWriteResultDto
  /** Time or place before the save, when either changed. */
  previous: RehearsalDto["previous"]
}

/** Several times to choose from are stored now. */
export interface Chosen {
  poll: RehearsalPollDto
  /** Nobody could answer before. */
  isNew: boolean
}

/** Books or updates the rehearsal, or the times to choose from, and notices when somebody else changed it meanwhile. */
export function useSaveRehearsal({
  spaceId,
  rehearsal,
  onlyTimes = false,
  timeZone,
  listHref,
  form: { base, isDirty, continueFrom, clearDraft, showErrors },
}: {
  spaceId: string
  /** The latest version from the server; undefined for a new rehearsal. */
  rehearsal: Planned | undefined
  /** Other times for a rehearsal that has one. */
  onlyTimes?: boolean
  timeZone: string
  listHref: string
  form: RehearsalForm
}) {
  const { planner, polls } = useTexts("show")
  const navigate = useNavigate()
  const [create, creating] = useCreateRehearsalMutation()
  const [update, updating] = useUpdateRehearsalMutation()
  const [startPoll, starting] = useStartPollMutation()
  const [updatePoll, updatingPoll] = useUpdatePollMutation()
  const [chooseAgain, choosing] = useChooseAgainMutation()
  const [refusedBy, setRefusedBy] = useState<Planned | null>(null)
  const [saved, setSaved] = useState<Saved | null>(null)
  const [chosen, setChosen] = useState<Chosen | null>(null)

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
    try {
      if (values.together) await saveTimes(values, onto)
      else await saveOne(values, onto as RehearsalDto | undefined)
    } catch (error) {
      const problem = (error as ApiError).problem
      if (problem?.code === "rehearsal/duplicate") {
        clearDraft()
        notify.success(planner.alreadyBooked)
        navigate(listHref)
        return
      }
      if (problem?.code === "poll/closed" && onto) {
        // Somebody has set the time meanwhile, or it has begun. There it says which.
        clearDraft()
        notify.failed(error, planner.notSaved)
        navigate(`${listHref}?answers=${onto.id}`)
        return
      }
      if (isConflict(error)) {
        if (problem?.current) setRefusedBy(problem.current as Planned)
        return
      }
      const fields = serverFormErrors(error)
      if (Object.keys(fields).length > 0) showErrors(fields)
      else
        notify.failed(
          error,
          values.together && !onto
            ? polls.planner.notStarted
            : planner.notSaved,
          { retry: () => void save(values, onto) }
        )
    }
  }

  const saveOne = async (
    values: RehearsalFormValues,
    onto: RehearsalDto | undefined
  ) => {
    const { validateRehearsal } = await loadChecks()
    const checked = validateRehearsal(values, timeZone, onto?.version)
    if (!checked.ok) {
      showErrors(checked.errors)
      return
    }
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
  }

  const saveTimes = async (
    values: RehearsalFormValues,
    onto: Planned | undefined
  ) => {
    // The same version can have more times by now: suggesting one does not raise it.
    const of = latest && latest.version === onto?.version ? latest : onto
    const isSet = of !== undefined && !isPoll(of)
    const { validateTimes } = await loadChecks()
    const checked = validateTimes(values, of, {
      now: Date.now(),
      timeZone,
      present: isSet ? Date.parse(of.startsAt) : undefined,
      onlyTimes,
    })
    if (!checked.ok) {
      showErrors(checked.errors)
      return
    }
    const { addTimes, removeTimeIds, version, ...about } = checked.input
    const poll = !of
      ? await startPoll({
          sid: spaceId,
          body: { ...about, times: addTimes },
        }).unwrap()
      : isSet
        ? await chooseAgain({
            sid: spaceId,
            id: of.id,
            body: { addTimes, removeTimeIds, version },
          }).unwrap()
        : await updatePoll({
            sid: spaceId,
            id: of.id,
            body: checked.input,
          }).unwrap()
    clearDraft()
    setChosen({
      poll,
      isNew: !of || (isSet && of.again?.state !== "open"),
    })
  }

  return {
    save,
    saved,
    chosen,
    saving: [creating, updating, starting, updatingPoll, choosing].some(
      (request) => request.isLoading
    ),
    newer: isDirty ? newer : null,
  }
}
