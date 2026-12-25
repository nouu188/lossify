import { useEffect, useState, type Ref } from "react"
import { Copy } from "lucide-react"
import {
  Controller,
  useForm,
  useWatch,
  type SubmitHandler,
  type UseFormReturn,
} from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

import { ConflictNotice } from "@/components/states/conflict-notice"
import { FieldError } from "@/components/states/field-error"
import { CoverPicker } from "@/components/shared/cover-picker"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useDraft } from "@/hooks/use-draft"
import { notify } from "@/lib/notify"
import {
  applyFieldErrors,
  fieldErrors,
  isConflict,
  isDuplicate,
  problemMessage,
} from "@/lib/problem"
import { copyText } from "@/lib/clipboard"
import { formatLength, parseLength } from "@/lib/duration"
import { cn } from "@/lib/utils"
import {
  updateSongSchema,
  type SongDto,
  type SongPart,
  type SpaceMemberDto,
  type UpdateSongInput,
} from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { useUpdateSongMutation } from "@/app/api/endpoints/songs"
import { mergeSong } from "@/pages/song/edit/merge"
import { PartsEditor } from "@/pages/song/edit/parts-editor"
import {
  newerSong,
  plainText,
  toFormValues,
} from "@/pages/song/edit/song-values"
import { MeterSelect } from "@/pages/song/meter-select"
import { TapButton } from "@/pages/song/tap-button"
import { textsNow, useTexts } from "@/texts"

export function SongForm({
  song,
  members,
  songs,
  canCast,
  clubParts,
  meId,
  realTempo,
  gone,
  onDirtyChange,
  onSaved,
  onCancel,
  askDiscard,
  onKeepEditing,
  onDiscard,
}: {
  song: SongDto
  members: SpaceMemberDto[]
  songs: { parts: SongPart[] }[]
  /** Without it the parts are not shown, and go back as they came. */
  canCast: boolean
  clubParts: string[]
  meId: string | null
  realTempo: (tapped: number) => number
  /** The song was deleted while the form was open: read-only, with `copyMine`. */
  gone: boolean
  onDirtyChange: (dirty: boolean) => void
  onSaved: () => void
  /** Cancel, or closing the dialog, asks first when there are unsaved edits. */
  onCancel: () => void
  /** Shows "Discard your changes?" above the footer buttons. */
  askDiscard: boolean
  onKeepEditing: () => void
  onDiscard: () => void
}) {
  const t = useTexts("show")
  const words = t.songForm
  const [updateSong] = useUpdateSongMutation()
  const [conflict, setConflict] = useState<SongDto | null>(null)
  /** Another song of the show is called this. Sending the same name again cannot help. */
  const [taken, setTaken] = useState<
    ({ error: unknown } & Pick<UpdateSongInput, "title" | "artist">) | null
  >(null)
  const memberName = (id: string) =>
    members.find((m) => m.memberId === id)?.name

  const form = useForm<UpdateSongInput>({
    resolver: zodResolver(updateSongSchema),
    defaultValues: toFormValues(song),
    mode: "onTouched",
    reValidateMode: "onChange",
  })
  const {
    control,
    register,
    handleSubmit,
    formState,
    reset,
    setError,
    setFocus,
    setValue,
    getValues,
  } = form
  const values = useWatch({ control }) as UpdateSongInput
  // eslint-disable-next-line texts/no-untranslated -- where the draft is kept, never shown
  const draftKey = `song:${song.id}:${song.version}`
  // Only unsent edits are kept: an untouched sheet writes nothing, so reopening it shows no "restored" notice.
  const { restored, clear: clearDraft } = useDraft<UpdateSongInput>(
    draftKey,
    values,
    !gone && formState.isDirty
  )

  useEffect(() => {
    if (!restored) return
    reset({ ...restored, version: song.version }, { keepDefaultValues: true })
    notify.success(textsNow().common.draftRestored)
  }, [restored, reset, song.version])

  useEffect(() => {
    onDirtyChange(formState.isDirty)
  }, [formState.isDirty, onDirtyChange])

  const save = async (data: UpdateSongInput) => {
    if (!formState.isDirty) return onSaved()
    try {
      await updateSong({
        sid: song.spaceId,
        songId: song.id,
        body: data,
      }).unwrap()
      clearDraft()
      notify.success(words.saved({ song: data.title }))
      onSaved()
    } catch (error) {
      if (isConflict(error)) {
        const current = newerSong(error)
        if (current) setConflict(current)
        return
      }
      if (isDuplicate(error)) {
        setTaken({ error, title: data.title, artist: data.artist })
        setFocus("title")
        return
      }
      const serverErrors = fieldErrors(error)
      if (Object.keys(serverErrors).length > 0) {
        applyFieldErrors(setError, error)
        return
      }
      notify.failed(error, words.failed({ song: data.title }), {
        retry: () => void handleSubmit(save)(),
      })
    }
  }

  const onSubmit: SubmitHandler<UpdateSongInput> = (data) => save(data)

  const useTheirs = () => {
    if (!conflict) return
    reset(toFormValues(conflict))
    setConflict(null)
  }

  const applyMine = () => {
    if (!conflict) return
    const theirs = toFormValues(conflict)
    const mine = mergeSong(
      formState.defaultValues as UpdateSongInput,
      getValues(),
      theirs
    )
    // Even another order of the parts is a change that only show admins may make.
    if (!canCast) mine.parts = theirs.parts
    reset(theirs)
    reset(mine, { keepDefaultValues: true })
    setConflict(null)
    void handleSubmit(save)()
  }

  const discard = () => {
    clearDraft()
    onDiscard()
  }

  const copyMine = async () => {
    const ok = await copyText(plainText(t, getValues(), members))
    if (ok) notify.success(words.copied)
    else notify.error(t.shared.cannotCopy)
  }

  const errors = formState.errors
  const titleId = "song-title"
  const isTaken =
    taken?.title === values.title?.trim() &&
    taken.artist === values.artist?.trim()
  const titleError =
    errors.title?.message ??
    (isTaken
      ? `${problemMessage(taken.error, words.taken)} ${words.nameAnother}`
      : undefined)

  return (
    <form
      id="song-form"
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        void handleSubmit(onSubmit)(event)
      }}
      noValidate
    >
      {gone && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <p>{words.gone}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void copyMine()}
          >
            <Copy data-icon="inline-start" />
            {words.copyMine}
          </Button>
        </div>
      )}

      {conflict && (
        <ConflictNotice
          name={conflict.updatedBy?.name}
          changedAt={conflict.updatedAt}
          onUseTheirs={useTheirs}
          onApplyMine={applyMine}
        />
      )}

      <fieldset disabled={gone} className="grid gap-5 disabled:opacity-80">
        <div className="grid gap-1.5">
          <Label htmlFor={titleId}>{words.title}</Label>
          <Input
            id={titleId}
            autoComplete="off"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? "song-title-error" : undefined}
            {...register("title")}
          />
          <FieldError id="song-title-error" message={titleError} />
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="song-artist">{words.artist}</Label>
          <Input id="song-artist" autoComplete="off" {...register("artist")} />
          <FieldError message={errors.artist?.message} />
        </div>

        <TextField
          form={form}
          name="recordingUrl"
          label={words.recording}
          type="url"
          placeholder={words.recordingLike}
        />
        {song.cues.length > 0 && (
          <LostParts form={form} recordingUrl={song.recordingUrl} />
        )}
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
          <TextField
            form={form}
            name="tone"
            label={words.ourKey}
            placeholder="G"
          />
          <TextField
            form={form}
            name="toneChange"
            label={words.keyChange}
            placeholder="A"
          />
          <TextField
            form={form}
            name="recordingTone"
            label={words.recordingKey}
            placeholder="C"
          />
          <LengthField form={form} />
          <TempoField form={form} realTempo={realTempo} />
          <div className="col-span-2 grid content-start gap-1.5">
            <Label htmlFor="song-meter">{t.song.metronome.meter}</Label>
            <Controller
              control={control}
              name="meter"
              render={({ field }) => (
                <MeterSelect
                  id="song-meter"
                  ref={field.ref}
                  value={field.value ?? null}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  empty={words.noMeter}
                  clearable
                />
              )}
            />
          </div>
        </div>
        <TextField
          form={form}
          name="chartUrl"
          label={t.music.sheet}
          type="url"
          placeholder={words.sheetLike}
        />

        <div className="grid gap-1.5">
          <Label htmlFor="song-notes">{t.music.notes}</Label>
          <Textarea id="song-notes" rows={3} {...register("notes")} />
          <FieldError message={errors.notes?.message} />
        </div>

        {canCast && (
          <section aria-labelledby="song-parts-heading" className="grid gap-2">
            <h3 id="song-parts-heading" className="text-lg font-bold">
              {t.music.cast}
            </h3>
            <PartsEditor
              control={control}
              register={register}
              errors={errors}
              members={members}
              songs={songs}
              clubParts={clubParts}
              meId={meId}
              memberName={memberName}
              formId="song"
              submitCount={formState.submitCount}
            />
            <FieldError
              message={
                errors.parts?.root?.message ??
                (typeof errors.parts?.message === "string"
                  ? errors.parts.message
                  : undefined)
              }
            />
          </section>
        )}

        <section aria-labelledby="song-cover-heading" className="grid gap-3">
          <h3 id="song-cover-heading" className="text-lg font-bold">
            {words.cover}
          </h3>
          <CoverPicker
            idPrefix="song"
            title={values.title}
            value={values.cover ?? song.cover}
            onChange={(cover) =>
              setValue("cover", cover, { shouldDirty: true })
            }
          />
        </section>
      </fieldset>

      {!gone && (
        // Sticky footer: the discard prompt sits above the buttons, so it never covers Cancel or Save.
        <div
          className={cn(
            "sticky bottom-0 -mx-1 grid gap-3 border-t bg-popover px-1 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]",
            !askDiscard && "tight:static"
          )}
        >
          {askDiscard && (
            <div
              role="group"
              aria-label={words.leave}
              className="flex flex-wrap items-center gap-2 rounded-lg border bg-warning/10 p-3 text-sm"
            >
              <span className="min-w-0 flex-1">{words.leaveQuestion}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onKeepEditing}
              >
                {words.goOn}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={discard}
              >
                {t.common.discard}
              </Button>
            </div>
          )}
          <div className="dialog-buttons">
            <Button type="button" variant="outline" onClick={onCancel}>
              {t.common.cancel}
            </Button>
            <PendingButton type="submit" pending={formState.isSubmitting}>
              {t.common.save}
            </PendingButton>
          </div>
        </div>
      )}
    </form>
  )
}

/** An optional line of text; empty is stored as null. */
function TextField({
  form: { register, formState },
  name,
  label,
  type,
  placeholder,
}: {
  form: UseFormReturn<UpdateSongInput>
  name: "recordingUrl" | "chartUrl" | "tone" | "toneChange" | "recordingTone"
  label: string
  type?: "url"
  placeholder: string
}) {
  const id = `song-${name}`
  const message = formState.errors[name]?.message
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        inputMode={type}
        autoComplete="off"
        placeholder={placeholder}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? `${id}-error` : undefined}
        {...register(name, { setValueAs: (v: string | null) => v || null })}
      />
      <FieldError id={`${id}-error`} message={message} />
    </div>
  )
}

/** The marked parts are times in this one recording. Said before it is saved: nothing brings them back. */
function LostParts({
  form: { control },
  recordingUrl,
}: {
  form: UseFormReturn<UpdateSongInput>
  recordingUrl: string | null
}) {
  const words = useTexts("show").songForm
  const typed = useWatch({ control, name: "recordingUrl" })
  return (
    <p role="status" className="-mt-3 text-sm text-pretty empty:hidden">
      {(typed || null) !== recordingUrl && words.losesParts}
    </p>
  )
}

/** Typed, or tapped along with the song. */
function TempoField({
  form: { register, setValue, formState },
  realTempo,
}: {
  form: UseFormReturn<UpdateSongInput>
  realTempo: (tapped: number) => number
}) {
  const t = useTexts("show")
  const invalid = formState.errors.tempo !== undefined
  return (
    <div className="col-span-2 grid content-start gap-1.5">
      <Label htmlFor="song-tempo" className="flex-wrap">
        {t.music.tempo}
        <span className="font-normal text-muted-foreground">
          {t.song.tempo.unit()}
        </span>
      </Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="song-tempo"
          className="flex-1 basis-24"
          inputMode="numeric"
          autoComplete="off"
          placeholder="92"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "song-tempo-error" : undefined}
          {...register("tempo", {
            setValueAs: (v: string | number | null) =>
              v === null || v === "" ? null : Number(v),
          })}
        />
        <TapButton
          variant="outline"
          onTempo={(tapped) =>
            setValue("tempo", realTempo(tapped), {
              shouldDirty: true,
              shouldValidate: true,
            })
          }
        />
      </div>
      <FieldError
        id="song-tempo-error"
        message={
          invalid
            ? t.songForm.tempoWrong({
                min: LIMITS.tempoMin,
                max: LIMITS.tempoMax,
              })
            : undefined
        }
      />
    </div>
  )
}

const lengthText = (seconds: number | null) =>
  seconds ? formatLength(seconds) : ""

/** Typed as minutes and seconds ("4:05"), kept as seconds. */
function LengthField({
  form: { control },
}: {
  form: UseFormReturn<UpdateSongInput>
}) {
  const t = useTexts("show")
  return (
    <Controller
      control={control}
      name="durationSec"
      render={({ field, fieldState }) => (
        <div className="grid content-start gap-1.5">
          <Label htmlFor="song-length">{t.music.length}</Label>
          <LengthInput {...field} invalid={fieldState.invalid} />
          <FieldError
            id="song-length-error"
            message={fieldState.error && t.songForm.lengthWrong}
          />
        </div>
      )}
    />
  )
}

function LengthInput({
  value,
  onChange,
  onBlur,
  ref,
  invalid,
}: {
  value: number | null
  onChange: (seconds: number | null) => void
  onBlur: () => void
  ref: Ref<HTMLInputElement>
  invalid: boolean
}) {
  const [text, setText] = useState(lengthText(value))
  const [shown, setShown] = useState(value)
  // The form was given another value (a restored draft, someone else's version): show that one.
  if (!Object.is(shown, value)) {
    setShown(value)
    if (!Object.is(parseLength(text), value)) setText(lengthText(value))
  }
  return (
    <Input
      id="song-length"
      ref={ref}
      autoComplete="off"
      placeholder="4:05"
      value={text}
      onChange={(event) => {
        setText(event.target.value)
        onChange(parseLength(event.target.value))
      }}
      onBlur={onBlur}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? "song-length-error" : undefined}
    />
  )
}
