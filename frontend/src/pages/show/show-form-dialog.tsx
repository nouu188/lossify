import { useEffect, useState, type ComponentProps, type ReactNode } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useNavigate } from "react-router-dom"
import { z } from "zod"

import { useGetBackstageQuery } from "@/app/api/endpoints/backstage"
import {
  useCreateSpaceMutation,
  useListSpacesQuery,
  useUpdateSpaceMutation,
} from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { CoverPicker } from "@/components/shared/cover-picker"
import { DateField } from "@/components/shared/date-field"
import { PendingButton } from "@/components/shared/pending-button"
import { SheetCover } from "@/components/shared/sheet-cover"
import { TimeSelect } from "@/components/shared/time-select"
import { ConflictNotice } from "@/components/states/conflict-notice"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { InkContext } from "@/components/ui/ink"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  coverSchema,
  type Cover,
  type SpaceDto,
  type SpaceSummaryDto,
} from "@/contracts/api"
import { BACKSTAGE, LIMITS } from "@/contracts/constants"
import { why } from "@/contracts/problems"
import {
  coverForShow,
  DAY,
  isOverForAdmins,
  zonedParts,
  zonedToInstant,
} from "@/contracts/logic"
import { useDraft } from "@/hooks/use-draft"
import { useFormat } from "@/hooks/use-format"
import { useIsMobile } from "@/hooks/use-mobile"
import { useNow } from "@/hooks/use-now"
import { notify } from "@/lib/notify"
import {
  applyFieldErrors,
  isApiError,
  isConflict,
  isDuplicate,
  problemMessage,
} from "@/lib/problem"
import { cn } from "@/lib/utils"
import { textsNow, useTexts } from "@/texts"
import type { TextsOf } from "@/texts/packs"

const FORM_ID = "show-form"
/** The drawing follows the name once typing pauses: a new picture on every key would flash. */
const NAME_PAUSE_MS = 350

/** The rules of this form name their text in `show.form.wrong`. The server's reasons are for FieldError. */
type Rule = keyof TextsOf<"show">["show"]["form"]["wrong"]
const rule = (name: Rule) => name

const formSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, rule("noName"))
    .max(LIMITS.nameMax, rule("longName")),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, rule("noDate")),
  time: z.string().regex(/^\d{2}:\d{2}$/, rule("noTime")),
  venue: z.string().max(LIMITS.venueMax, rule("longVenue")),
  description: z.string().max(LIMITS.descriptionMax, rule("longDescription")),
  /** null = nobody chose one yet, so it follows the name. */
  cover: coverSchema.nullable(),
})
type FormValues = z.infer<typeof formSchema>

interface ShowFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  wid: string
  /** Present = edit this show; absent = create a new one. */
  space?: SpaceSummaryDto | null
}

/** Create or edit a show, next to a cover that changes as you type and choose. */
export default function ShowFormDialog(props: ShowFormProps) {
  // Gone once it has closed, so every open starts from fresh (or restored) values.
  const [mounted, setMounted] = useState(props.open)
  if (props.open && !mounted) setMounted(true)
  return mounted ? (
    <ShowForm {...props} onClosed={() => setMounted(false)} />
  ) : null
}

function valuesFromShow(show: SpaceSummaryDto, timeZone: string): FormValues {
  const { ymd, hm } = zonedParts(Date.parse(show.eventAt), timeZone)
  return {
    name: show.name,
    date: ymd,
    time: hm,
    venue: show.venue,
    description: show.description,
    cover: show.cover,
  }
}

function useSettled(value: string, ms: number): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

function ShowForm({
  open,
  onOpenChange,
  onClosed,
  wid,
  space,
}: ShowFormProps & { onClosed: () => void }) {
  const t = useTexts("show")
  const words = t.show.form
  const format = useFormat()
  const navigate = useNavigate()
  const now = useNow()
  const { isClubAdmin } = useSession()
  const isMobile = useIsMobile()
  const { data: shows = [] } = useListSpacesQuery(wid, { skip: !!space })
  const [createSpace] = useCreateSpaceMutation()
  const [updateSpace] = useUpdateSpaceMutation()
  const [saving, setSaving] = useState(false)
  /** The last try to save it, when that failed. */
  const [failure, setFailure] = useState<{
    error: unknown
    show: string
  } | null>(null)
  const [version, setVersion] = useState(space?.version ?? 0)
  const [conflict, setConflict] = useState<SpaceDto | null>(null)
  const [coverOpen, setCoverOpen] = useState(false)

  // The version the dialog opened at is part of the draft key: a draft made against an older show is never restored.
  const [openedVersion] = useState(space?.version ?? 0)
  const draftKey = space ? `show-${space.id}-v${openedVersion}` : "show-new"
  const defaults: FormValues = space
    ? valuesFromShow(space, format.timeZone)
    : {
        name: "",
        // Most shows are planned weeks ahead: a day that is filled in here would be taken for the right one.
        date: "",
        time: "19:30",
        venue: "",
        description: "",
        cover: null,
      }

  const storedDraft = useDraft<FormValues>(draftKey, defaults, false)
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: defaults,
  })
  const watched = useWatch({ control: form.control }) as FormValues
  // Only unsent edits are kept; an untouched form leaves no draft behind.
  const draft = useDraft<FormValues>(draftKey, watched, form.formState.isDirty)
  const { restored } = storedDraft

  useEffect(() => {
    if (!restored) return
    // On top of the defaults, not as the defaults: these are edits, and a conflict must know them from the rest.
    form.reset(
      { ...form.getValues(), ...restored },
      { keepDefaultValues: true }
    )
    notify.success(textsNow().common.draftRestored)
  }, [restored, form])

  const coverOf = (name: string) =>
    coverForShow(
      name.trim(),
      shows.map((show) => show.cover)
    )
  const settledName = useSettled(watched.name, NAME_PAUSE_MS)
  const cover = watched.cover ?? coverOf(settledName)
  const chooseCover = (next: Cover) =>
    form.setValue("cover", next, { shouldDirty: true })

  const eventAt =
    watched.date && watched.time
      ? zonedToInstant(watched.date, watched.time, format.timeZone)
      : null
  const isPast = eventAt !== null && eventAt.getTime() < now
  const { date: newDate, time: newTime } = form.formState.dirtyFields
  /** What a new date, chosen here, does to the rights that show admins have until a day after the show. */
  const [wasOver, isOver] =
    space && eventAt && !isClubAdmin && (newDate || newTime)
      ? [Date.parse(space.eventAt), eventAt.getTime()].map((date) =>
          isOverForAdmins(date, now)
        )
      : []
  /** It would give them back, so somebody else decides about it. */
  const askClubAdmin = wasOver && !isOver && !conflict
  /** A slip in the year takes the backstage pictures away from everybody. */
  const picturesEnd = now - BACKSTAGE.daysAfter * DAY
  const endsPictures =
    eventAt !== null &&
    (newDate || newTime) === true &&
    eventAt.getTime() <= picturesEnd &&
    Date.parse(space?.eventAt ?? "") > picturesEnd
  const losesPictures = useGetBackstageQuery(space?.id ?? "", {
    skip: !endsPictures,
  }).data?.pictures.some(({ isKept }) => !isKept)

  const submit = async (values: FormValues, expectedVersion: number) => {
    setFailure(null)
    setSaving(true)
    const name = values.name.trim()
    const body = {
      name,
      eventAt: zonedToInstant(
        values.date,
        values.time,
        format.timeZone
      ).toISOString(),
      venue: values.venue.trim(),
      description: values.description.trim(),
      cover: values.cover ?? coverOf(name),
    }
    try {
      if (space) {
        await updateSpace({
          sid: space.id,
          body: { ...body, version: expectedVersion },
        }).unwrap()
        notify.success(words.saved({ show: name }))
        draft.clear()
        onOpenChange(false)
      } else {
        const created = await createSpace({ wid, body }).unwrap()
        notify.success(words.created({ show: created.name }))
        draft.clear()
        onOpenChange(false)
        navigate(`/app/shows/${created.id}/lineup`)
      }
    } catch (error) {
      if (isDuplicate(error)) {
        form.setError("name", {
          type: "server",
          message: why("show/same-name", { name }),
        })
        form.setFocus("name")
      } else if (
        isConflict(error) &&
        isApiError(error) &&
        error.problem?.current
      ) {
        setConflict(error.problem.current as SpaceDto)
      } else if (isApiError(error) && error.status === 422) {
        applyFieldErrors(form.setError, error)
      } else if (!notify.refused(error, words.failed({ show: name }))) {
        setFailure({ error, show: name })
      }
    } finally {
      setSaving(false)
    }
  }

  const useTheirs = () => {
    if (!conflict) return
    form.reset(valuesFromShow(conflict, format.timeZone))
    setVersion(conflict.version)
    setConflict(null)
  }

  const applyMine = () => {
    if (!conflict) return
    const current = conflict.version
    form.reset(valuesFromShow(conflict, format.timeZone), {
      keepDirtyValues: true,
    })
    setVersion(current)
    setConflict(null)
    void form.handleSubmit((values) => submit(values, current))()
  }

  const errorOf = (
    field: "name" | "date" | "time" | "venue" | "description"
  ) => {
    const message = form.formState.errors[field]?.message
    return message && Object.hasOwn(words.wrong, message)
      ? words.wrong[message as Rule]
      : message
  }
  const heading = space ? t.show.edit : t.common.newShow
  const description = space ? undefined : words.why
  const coverTitle = watched.name.trim() || words.unnamed

  const notices = (
    <>
      {conflict && (
        <ConflictNotice onUseTheirs={useTheirs} onApplyMine={applyMine} />
      )}
      {failure && (
        <p role="alert" className="text-sm text-destructive-text">
          {problemMessage(failure.error, words.failed(failure))}
        </p>
      )}
    </>
  )
  const nameField = (
    <TextField
      label={words.name}
      id="show-name"
      error={errorOf("name")}
      autoComplete="off"
      {...form.register("name")}
    />
  )
  const otherFields = (
    <>
      <div className="grid gap-2">
        {/* The date needs more room than the time. With large text it has a line of its own. */}
        <div className="flex flex-wrap items-start gap-3">
          <Controller
            control={form.control}
            name="date"
            render={({ field }) => (
              <div className="grid flex-[3_1_11rem] gap-2">
                <Label htmlFor="show-date">{words.date}</Label>
                <DateField
                  {...field}
                  id="show-date"
                  error={errorOf("date")}
                  aria-describedby={eventAt ? "show-away" : undefined}
                />
              </div>
            )}
          />
          <Controller
            control={form.control}
            name="time"
            render={({ field }) => (
              <Field
                label={words.startTime}
                id="show-time"
                error={errorOf("time")}
                className="flex-[2_1_6.5rem]"
              >
                <TimeSelect
                  minutes={15}
                  {...field}
                  {...fieldProps("show-time", errorOf("time"))}
                />
              </Field>
            )}
          />
        </div>
        {eventAt && (
          <p
            id="show-away"
            role={askClubAdmin ? "alert" : undefined}
            className={cn(
              "text-sm first-letter:uppercase",
              askClubAdmin ? "text-destructive-text" : "text-muted-foreground"
            )}
          >
            {askClubAdmin
              ? words.askClubAdmin
              : isPast
                ? [
                    wasOver === false && isOver
                      ? words.pastForGood
                      : words.past,
                    endsPictures && losesPictures && words.losesPictures,
                  ]
                    .filter(Boolean)
                    .join(" ")
                : format.countdown(eventAt.toISOString(), now)}
          </p>
        )}
      </div>
      <TextField
        label={words.venue}
        id="show-venue"
        autoComplete="off"
        error={errorOf("venue")}
        {...form.register("venue")}
      />
      <Field
        label={words.description}
        id="show-description"
        error={errorOf("description")}
      >
        <Textarea
          className="dark:bg-background"
          {...fieldProps("show-description", errorOf("description"))}
          {...form.register("description")}
        />
      </Field>
    </>
  )
  const onSubmit = form.handleSubmit((values) =>
    askClubAdmin ? undefined : submit(values, version)
  )
  const actions = (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          // Cancel means the edits are dropped, so they must not come back on the next open.
          draft.clear()
          onOpenChange(false)
        }}
      >
        {t.common.cancel}
      </Button>
      <PendingButton
        type="submit"
        form={FORM_ID}
        pending={saving}
        blocked={askClubAdmin}
      >
        {space ? words.save : words.create}
      </PendingButton>
    </>
  )

  const root = {
    open,
    onOpenChange,
    onOpenChangeComplete: (isOpen: boolean) => !isOpen && onClosed(),
  }
  // Not autoFocus: that would run before the dialog notes which button opened it and gets the focus back.
  const initialFocus = () => document.getElementById("show-name")

  // The form has the colours of its cover, and so has the calendar that opens from it.
  if (isMobile) {
    return (
      <InkContext value={cover.ink}>
        <Drawer {...root}>
          <DrawerContent initialFocus={initialFocus} className="max-h-[92dvh]">
            <DrawerHeader>
              <DrawerTitle>{heading}</DrawerTitle>
              {description && (
                <DrawerDescription>{description}</DrawerDescription>
              )}
            </DrawerHeader>
            <form
              id={FORM_ID}
              noValidate
              onSubmit={onSubmit}
              className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-5 overflow-y-auto px-5 pt-1 pb-5 tight:flex-none"
            >
              {notices}
              <div className="flex flex-wrap gap-4">
                <SheetCover
                  cover={cover}
                  title={coverTitle}
                  titleAs="p"
                  className="w-28 shrink-0"
                />
                <div className="flex min-w-0 flex-1 basis-40 flex-col items-start justify-between gap-3">
                  {nameField}
                  <Button
                    type="button"
                    variant="outline"
                    aria-expanded={coverOpen}
                    onClick={() => setCoverOpen(!coverOpen)}
                  >
                    {coverOpen ? words.keepCover : words.changeCover}
                  </Button>
                </div>
              </div>
              {coverOpen && (
                <CoverPicker
                  value={cover}
                  onChange={chooseCover}
                  idPrefix="show-cover"
                />
              )}
              {otherFields}
            </form>
            <DrawerFooter className="border-t pt-3">{actions}</DrawerFooter>
          </DrawerContent>
        </Drawer>
      </InkContext>
    )
  }

  return (
    <InkContext value={cover.ink}>
      <Dialog {...root}>
        <DialogContent
          initialFocus={initialFocus}
          className="max-h-[94dvh] max-w-4xl grid-cols-[19rem_minmax(0,1fr)] gap-0 p-0 sm:p-0"
        >
          <div className="bg-ink/12 p-6">
            <CoverPicker
              value={cover}
              onChange={chooseCover}
              title={coverTitle}
              idPrefix="show-cover"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-6 p-6 md:p-8">
            <DialogHeader>
              <DialogTitle>{heading}</DialogTitle>
              {description && (
                <DialogDescription>{description}</DialogDescription>
              )}
            </DialogHeader>
            <form
              id={FORM_ID}
              noValidate
              onSubmit={onSubmit}
              className="grid gap-5"
            >
              {notices}
              {nameField}
              {otherFields}
            </form>
            <DialogFooter className="mt-auto">{actions}</DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </InkContext>
  )
}

const errorId = (id: string, error: string | undefined) =>
  error ? `${id}-error` : undefined
const fieldProps = (id: string, error: string | undefined) => ({
  id,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": errorId(id, error),
})

function Field({
  label,
  id,
  error,
  className = "w-full",
  children,
}: {
  label: string
  id: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn("grid gap-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      <FieldError id={errorId(id, error)} message={error} />
    </div>
  )
}

function TextField({
  label,
  id,
  error,
  ...props
}: ComponentProps<typeof Input> & {
  label: string
  id: string
  error?: string
}) {
  return (
    <Field label={label} id={id} error={error}>
      <Input {...props} {...fieldProps(id, error)} />
    </Field>
  )
}
