import { ExternalLink } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Controller, useWatch, type UseFormReturn } from "react-hook-form"
import { Link } from "react-router-dom"
import type { z } from "zod"

import { useCreateSongMutation } from "@/app/api/endpoints/songs"
import { CoverThumb } from "@/components/shared/cover-thumb"
import { PendingButton } from "@/components/shared/pending-button"
import { TempoMark } from "@/components/shared/tempo-mark"
import { FieldError } from "@/components/states/field-error"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type {
  createSongSchema,
  CreateSongInput,
  DuplicateSongDto,
  LineupSection,
} from "@/contracts/api"
import { parseRecording } from "@/contracts/links"
import { coverFor, songDedupeKey } from "@/contracts/logic"
import { notify } from "@/lib/notify"
import {
  applyFieldErrors,
  fieldErrors,
  isApiError,
  isDuplicate,
  problemMessage,
} from "@/lib/problem"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"
import type { Wrap } from "@/texts/say"

export type SongForm = z.input<typeof createSongSchema>

/** `section`: null when it became an idea. */
export interface AddedSong {
  song: string
  section: string | null
}

const FORM_ID = "add-song-form"
const IDEAS = "ideas"

/** Everything except the title is optional. A song that came from a search is ready to add as it is. */
export function SongDetails({
  spaceId,
  sections,
  form,
  onAdded,
  onLeave,
}: {
  spaceId: string
  sections: LineupSection[]
  form: UseFormReturn<SongForm, unknown, CreateSongInput>
  onAdded: (added: AddedSong, another: boolean) => void
  onLeave: () => void
}) {
  const t = useTexts("show")
  const words = t.ideas.details
  const [createSong, { isLoading }] = useCreateSongMutation()
  const [duplicate, setDuplicate] = useState<DuplicateSongDto | null>(null)
  /** The last try to add it, when that failed. */
  const [failure, setFailure] = useState<{
    error: unknown
    song: string
  } | null>(null)
  const { register, control, formState } = form
  const { errors } = formState
  const [
    title = "",
    artist = "",
    recordingUrl,
    sectionId,
    tempo = null,
    meter = null,
  ] = useWatch({
    control,
    name: ["title", "artist", "recordingUrl", "sectionId", "tempo", "meter"],
  })
  const [startsNamed] = useState(title !== "")
  /** The song's cover follows its name, but only once the field is left: a new one per letter would flicker. */
  const [named, setNamed] = useState({ title, artist })
  const section = sections.find((s) => s.id === sectionId)?.name ?? null

  const clearNotices = () => {
    setDuplicate(null)
    setFailure(null)
  }

  const save = (another: boolean) =>
    form.handleSubmit(async (values) => {
      if (isLoading) return
      clearNotices()
      try {
        await createSong({ sid: spaceId, body: values }).unwrap()
        const added = { song: values.title, section }
        if (!another) notify.success(t.ideas.added(added))
        onAdded(added, another)
      } catch (error) {
        if (
          isDuplicate(error) &&
          isApiError(error) &&
          error.problem?.existing
        ) {
          setDuplicate(error.problem.existing as DuplicateSongDto)
        } else if (Object.keys(fieldErrors(error)).length > 0) {
          applyFieldErrors(form.setError, error)
        } else if (
          !notify.refused(error, words.failed({ song: values.title }))
        ) {
          setFailure({ error, song: values.title })
        }
      }
    })

  return (
    <>
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => void save(false)(event)}
        onChange={clearNotices}
        className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-5 pb-5 md:px-6"
      >
        <div className="flex gap-4">
          <CoverThumb
            cover={coverFor(songDedupeKey(named.title, named.artist))}
            size="lg"
            className="mt-5.5 max-[380px]:hidden"
          />
          <div
            className="grid min-w-0 flex-1 gap-4"
            onBlur={() => setNamed({ title, artist })}
          >
            <Field
              label={words.title}
              name="title"
              error={errors.title?.message}
            >
              {(field) => (
                <Input
                  {...field}
                  {...register("title")}
                  autoFocus={!startsNamed}
                  autoComplete="off"
                  className="font-semibold"
                />
              )}
            </Field>
            <Field
              label={words.artist}
              name="artist"
              error={errors.artist?.message}
            >
              {(field) => (
                <Input {...field} {...register("artist")} autoComplete="off" />
              )}
            </Field>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label={words.ourKey} name="tone" error={errors.tone?.message}>
            {(field) => (
              <Input
                {...field}
                {...register("tone")}
                placeholder={words.ourKeyLike}
                autoComplete="off"
              />
            )}
          </Field>
          <Field
            label={words.recordingKey}
            name="recordingTone"
            error={errors.recordingTone?.message}
          >
            {(field) => (
              <Input
                {...field}
                {...register("recordingTone")}
                placeholder={words.recordingKeyLike}
                autoComplete="off"
              />
            )}
          </Field>
          {(tempo !== null || meter !== null) && (
            <p className="col-span-full text-sm text-muted-foreground">
              {words.tempoFromBefore({
                mark: (
                  <TempoMark
                    tempo={tempo}
                    meter={meter}
                    className="text-foreground"
                  />
                ),
              })}
            </p>
          )}
        </div>

        <Field
          label={words.link}
          name="recordingUrl"
          error={errors.recordingUrl && words.linkWrong}
          hint={parseRecording(recordingUrl) && words.linkPlays}
          aside={
            !recordingUrl &&
            title && (
              <a
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${artist}`.trim())}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-ink-text underline-offset-4 hover:underline pointer-coarse:-my-3 pointer-coarse:py-3"
              >
                {words.findOnYouTube}
                <ExternalLink className="size-3.5" aria-hidden="true" />
                <span className="sr-only">{words.newTab}</span>
              </a>
            )
          }
        >
          {(field) => (
            <Input
              {...field}
              {...register("recordingUrl")}
              type="url"
              inputMode="url"
              autoComplete="off"
            />
          )}
        </Field>

        <Field label={words.note} name="notes" error={errors.notes?.message}>
          {(field) => (
            <Textarea
              {...field}
              {...register("notes")}
              rows={2}
              placeholder={words.noteLike}
              className="dark:bg-background"
            />
          )}
        </Field>

        {sections.length > 0 && (
          <Controller
            control={control}
            name="sectionId"
            render={({ field }) => (
              <div className="grid gap-1.5">
                <Label htmlFor="add-song-place">{words.where}</Label>
                <Select
                  value={field.value ?? IDEAS}
                  onValueChange={(value) =>
                    field.onChange(value === IDEAS ? undefined : value)
                  }
                  items={[
                    ...sections.map((s) => ({ label: s.name, value: s.id })),
                    { label: words.ideas, value: IDEAS },
                  ]}
                >
                  <SelectTrigger id="add-song-place">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sections.map((section) => (
                      <SelectItem key={section.id} value={section.id}>
                        {section.name}
                      </SelectItem>
                    ))}
                    <SelectItem value={IDEAS}>{words.ideas}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          />
        )}
      </form>

      <div className="grid shrink-0 gap-3 border-t px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom)+var(--drawer-keyboard-inset,0px))] md:px-6">
        {duplicate && (
          <AlreadyHere
            duplicate={duplicate}
            spaceId={spaceId}
            onLeave={onLeave}
          />
        )}
        {failure && (
          <p role="alert" className="text-sm text-destructive-text">
            {isApiError(failure.error) && failure.error.offline
              ? words.offline
              : problemMessage(failure.error, words.failed(failure))}
          </p>
        )}
        <div className="flex flex-col gap-2 md:flex-row-reverse">
          <PendingButton
            type="submit"
            form={FORM_ID}
            autoFocus={startsNamed}
            pending={isLoading}
            pendingLabel={t.common.adding}
          >
            {words.submit({ section })}
          </PendingButton>
          <PendingButton
            variant="ghost"
            blocked={isLoading}
            onClick={() => void save(true)()}
          >
            {words.submitAndNext}
          </PendingButton>
        </div>
      </div>
    </>
  )
}

function AlreadyHere({
  duplicate,
  spaceId,
  onLeave,
}: {
  duplicate: DuplicateSongDto
  spaceId: string
  onLeave: () => void
}) {
  const t = useTexts("show")
  const strong: Wrap = (words) => <span className="font-semibold">{words}</span>
  const link: Wrap = (words) => (
    <Link
      to={`/app/shows/${spaceId}/songs/${duplicate.id}`}
      onClick={onLeave}
      className="font-semibold text-ink-text underline underline-offset-4"
    >
      {words}
    </Link>
  )
  return (
    <p role="alert" className="rounded-xl bg-muted p-4 text-sm text-pretty">
      {t.ideas.details.duplicate({
        song: duplicate.title,
        inLineup: duplicate.finalized,
        name: duplicate.proposedByName,
        strong,
        link,
      })}
    </p>
  )
}

/** Label, field, then the error or the hint. Hands the field its id and error wiring. */
function Field({
  label,
  name,
  error,
  hint,
  aside,
  children,
}: {
  label: string
  name: string
  error?: string
  hint?: ReactNode
  /** Sits across from the label. */
  aside?: ReactNode
  children: (field: {
    id: string
    "aria-invalid"?: true
    "aria-describedby"?: string
  }) => ReactNode
}) {
  const id = `add-song-${name}`
  const helpId = `${id}-help`
  return (
    <div className="grid content-start gap-1.5">
      <div className={cn(aside && "flex items-center justify-between gap-3")}>
        <Label htmlFor={id}>{label}</Label>
        {aside}
      </div>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error || hint ? helpId : undefined,
      })}
      <FieldError id={helpId} message={error} />
      {!error && hint && (
        <p id={helpId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
