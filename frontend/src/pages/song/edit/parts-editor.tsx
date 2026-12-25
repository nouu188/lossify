import { useRef, useState, type ChangeEvent, type FocusEvent } from "react"
import {
  Controller,
  useFieldArray,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form"
import { Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { FieldError } from "@/components/states/field-error"
import type { SongPart, SpaceMemberDto, UpdateSongInput } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { PeoplePicker } from "@/pages/song/edit/people-picker"
import { useTexts } from "@/texts"

type FormPart = UpdateSongInput["parts"][number]

interface PartsEditorProps {
  control: Control<UpdateSongInput>
  register: UseFormRegister<UpdateSongInput>
  errors: FieldErrors<UpdateSongInput>
  members: SpaceMemberDto[]
  songs: { parts: SongPart[] }[]
  clubParts: string[]
  meId: string | null
  memberName: (memberId: string) => string | undefined
  formId: string
  /** How often someone tried to save the form. */
  submitCount: number
}

function removeFrom(set: Set<string>, key: string): Set<string> {
  const next = new Set(set)
  next.delete(key)
  return next
}

/** Field array of parts. Each part: name (club vocabulary or free text) and the people on it. */
export function PartsEditor({
  control,
  register,
  errors,
  members,
  songs,
  clubParts,
  meId,
  memberName,
  formId,
  submitCount,
}: PartsEditorProps) {
  const t = useTexts("show")
  const words = t.songForm.parts
  const { fields, append, remove } = useFieldArray({
    control,
    name: "parts",
    keyName: "rowKey",
  })
  const [confirmIndex, setConfirmIndex] = useState<number | null>(null)
  const watched = useWatch({ control, name: "parts" }) as FormPart[] | undefined
  const listId = `${formId}-club-parts`
  // A blank name shows its error only after the person typed something and then emptied it, or tried to save it.
  // Adding a part never shows "Enter a part name" straight away.
  const filled = useRef(new Set<string>())
  const [nameErrorKeys, setNameErrorKeys] = useState<Set<string>>(
    () => new Set()
  )
  const [seenSubmits, setSeenSubmits] = useState(submitCount)
  if (submitCount !== seenSubmits) {
    setSeenSubmits(submitCount)
    setNameErrorKeys(new Set(fields.map((field) => field.rowKey)))
  }

  const nameRegister = (index: number, key: string) => {
    const field = register(`parts.${index}.name`)
    return {
      ...field,
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const value = event.target.value
        if (value.trim()) {
          filled.current.add(key)
          setNameErrorKeys((prev) =>
            prev.has(key) ? removeFrom(prev, key) : prev
          )
        }
        return field.onChange(event)
      },
      onBlur: (event: FocusEvent<HTMLInputElement>) => {
        if (!event.target.value.trim() && filled.current.has(key)) {
          setNameErrorKeys((prev) =>
            prev.has(key) ? prev : new Set(prev).add(key)
          )
        }
        return field.onBlur(event)
      },
    }
  }

  const requestRemove = (index: number) => {
    const people = (watched?.[index]?.memberIds ?? [])
      .map((id) => memberName(id))
      .filter(Boolean)
    if (people.length > 0 && confirmIndex !== index) {
      setConfirmIndex(index)
      return
    }
    setConfirmIndex(null)
    remove(index)
  }

  return (
    <div className="grid gap-3">
      <datalist id={listId}>
        {clubParts.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {fields.length === 0 && (
        <p className="text-sm text-muted-foreground">{words.empty}</p>
      )}

      {fields.map((field, index) => {
        const partError = errors.parts?.[index]
        const name = watched?.[index]?.name ?? ""
        const memberIds = watched?.[index]?.memberIds ?? []
        const people = memberIds
          .map((id) => memberName(id))
          .filter((n): n is string => Boolean(n))
        const nameId = `${formId}-part-${index}-name`
        const peopleId = `${formId}-part-${index}-people`
        const nameErrorId = `${nameId}-error`
        const nameMessage = nameErrorKeys.has(field.rowKey)
          ? partError?.name?.message
          : undefined
        const peopleErrorId = `${peopleId}-error`
        const peopleMessage =
          partError?.memberIds?.message ??
          (Array.isArray(partError?.memberIds)
            ? partError?.memberIds.find((e) => e?.message)?.message
            : undefined)

        return (
          <fieldset key={field.rowKey} className="grid gap-2">
            <legend className="sr-only">{words.number(index + 1)}</legend>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
              <div className="grid gap-1">
                <Label htmlFor={nameId} className="sr-only">
                  {words.name}
                </Label>
                <Input
                  id={nameId}
                  list={listId}
                  autoComplete="off"
                  placeholder={words.nameLike}
                  aria-invalid={nameMessage ? true : undefined}
                  aria-describedby={nameMessage ? nameErrorId : undefined}
                  {...nameRegister(index, field.rowKey)}
                />
                <FieldError id={nameErrorId} message={nameMessage} />
              </div>
              <div className="grid gap-1 max-sm:order-last max-sm:col-span-2">
                <Label htmlFor={peopleId} className="sr-only">
                  {words.peopleOn({ part: name })}
                </Label>
                <Controller
                  control={control}
                  name={`parts.${index}.memberIds`}
                  render={({ field: memberField }) => (
                    <PeoplePicker
                      trigger={
                        <Button
                          id={peopleId}
                          type="button"
                          variant="outline"
                          aria-invalid={peopleMessage ? true : undefined}
                          aria-describedby={
                            peopleMessage ? peopleErrorId : undefined
                          }
                          className="h-auto min-h-10 w-full justify-start rounded-lg py-2 text-left font-normal whitespace-normal pointer-coarse:min-h-11"
                        />
                      }
                      part={name}
                      value={memberField.value ?? []}
                      onChange={memberField.onChange}
                      members={members}
                      songs={songs}
                      songParts={watched ?? []}
                      meId={meId}
                    >
                      <span
                        className={
                          people.length === 0
                            ? "text-muted-foreground"
                            : "min-w-0 wrap-anywhere"
                        }
                      >
                        {people.join(", ") || words.choosePeople}
                      </span>
                    </PeoplePicker>
                  )}
                />
                <FieldError id={peopleErrorId} message={peopleMessage} />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={words.remove({ part: name, number: index + 1 })}
                onClick={() => requestRemove(index)}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
            {confirmIndex === index && people.length > 0 && (
              <div
                role="group"
                aria-label={words.confirm}
                className="flex flex-wrap items-center gap-2 rounded-md bg-warning/10 p-2 text-sm"
              >
                <span className="min-w-[min(14rem,100%)] flex-1 wrap-break-word">
                  {words.question({ part: name, people })}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => requestRemove(index)}
                  >
                    {t.song.cast.removePart}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmIndex(null)}
                  >
                    {words.keep}
                  </Button>
                </div>
              </div>
            )}
          </fieldset>
        )
      })}

      {fields.length < LIMITS.partsPerSong && (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => append({ name: "", memberIds: [] } as FormPart)}
        >
          <Plus data-icon="inline-start" />
          {t.song.cast.addPart}
        </Button>
      )}
    </div>
  )
}
