import { Check, Plus } from "lucide-react"
import { useRef, useState, type AriaAttributes } from "react"

import { isOnList } from "@/app/api/gear-changes"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { FieldError } from "@/components/states/field-error"
import { LiveRegion } from "@/components/states/live-region"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { GearDto } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { cleanName, gearKey, normalizeText } from "@/contracts/logic"
import { discardDraft, readDraft, useDraft } from "@/hooks/use-draft"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import type { GearActions } from "@/pages/show/gear/use-gear"
import { useTexts } from "@/texts"

/**
 * Amps, cables and what else no part of a song asks for: one tap on what clubs often need, or a name of one's own. A second
 * tap takes it off again. What was taken off the list before is offered first. A name that is typed and not added yet is
 * added by "Done", and stays there when the sheet is closed another way. Mounted only while it is open.
 */
export function AddGearDialog({
  spaceId,
  gear,
  actions: { add, remove },
  onClose,
}: {
  spaceId: string
  gear: GearDto
  actions: Pick<GearActions, "add" | "remove">
  onClose: () => void
}) {
  const t = useTexts("show")
  const words = t.gear.adding
  // Settled once, so that nothing moves under the finger.
  const [offered] = useState(() => [
    ...gear.off,
    ...words.usual.filter(
      (name) =>
        !isOnList(gear, name) &&
        !gear.off.some((off) => gearKey(off) === gearKey(name))
    ),
  ])
  /** Names that were typed here, the newest first. */
  const [typed, setTyped] = useState<string[]>([])
  const draftKey = `add-gear-${spaceId}`
  const [name, setName] = useState(() => readDraft<string>(draftKey) ?? "")
  useDraft(draftKey, name, true)
  const [error, setError] = useState<string>()
  const [isFinishing, setIsFinishing] = useState(false)
  const [message, setMessage] = useState("")
  const field = useRef<HTMLInputElement>(null)
  const chips = [...typed, ...offered]
  const onList = chips.filter((chip) => isOnList(gear, chip))

  const toggle = (chip: string) => {
    const thing = gear.things.find((x) => gearKey(x.name) === gearKey(chip))
    if (thing) return remove(thing)
    add(chip).catch((failure: unknown) =>
      notify.failed(failure, t.gear.failed.add({ thing: chip }), {
        retry: () => toggle(chip),
      })
    )
  }
  const thing = cleanName(name)
  /** False: it says why, or has closed the sheet. */
  const submit = async (): Promise<boolean> => {
    if (!thing) {
      setError(t.problems["field/missing"]({ field: "thing" }))
      return false
    }
    if (isOnList(gear, thing)) {
      setError(t.problems["gear/on-list"]({ thing }))
      return false
    }
    setError(undefined)
    setName("")
    const isKnown = chips.some((chip) => gearKey(chip) === gearKey(thing))
    if (!isKnown) setTyped((names) => [thing, ...names])
    try {
      const { things } = await add(thing)
      setMessage(words.onList({ thing }))
      // It was known before, with other accents. That is its name.
      const known = things.find(
        (x) => normalizeText(x.name) === normalizeText(thing)
      )?.name
      if (known && gearKey(known) !== gearKey(thing))
        setTyped((names) =>
          names.flatMap((n) =>
            n !== thing ? n : offered.includes(known) ? [] : known
          )
        )
      return true
    } catch (failure) {
      if (!isKnown) setTyped((names) => names.filter((n) => n !== thing))
      if (notify.refused(failure, t.gear.failed.add({ thing }))) {
        onClose()
        return false
      }
      // What was typed comes back, unless the next name is there already.
      setName((next) => next || thing)
      setError(problemMessage(failure, t.gear.failed.add({ thing })))
      return false
    }
  }
  const finish = async () => {
    // Told a moment ago that it is on the list: there is nothing left to add.
    const isKnown = error !== undefined && isOnList(gear, thing)
    if (thing && !isKnown) {
      setIsFinishing(true)
      const isAdded = await submit()
      setIsFinishing(false)
      if (!isAdded) return field.current?.focus()
    }
    discardDraft(draftKey)
    onClose()
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t.gear.add}
      footer={
        <div className="dialog-buttons w-full">
          <PendingButton pending={isFinishing} onClick={() => void finish()}>
            {t.common.done}
          </PendingButton>
        </div>
      }
    >
      <div className="grid gap-6">
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            field.current?.focus()
            void submit()
          }}
        >
          <Label htmlFor="gear-name">{words.name}</Label>
          <div className="flex flex-wrap gap-2">
            <Input
              ref={field}
              id="gear-name"
              value={name}
              maxLength={LIMITS.gearNameMax}
              autoComplete="off"
              placeholder={words.example}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "gear-name-error" : undefined}
              onChange={(event) => {
                setName(event.target.value)
                setError(undefined)
              }}
              className="min-w-0 flex-1 basis-48"
            />
            <Button type="submit" variant="outline">
              {t.common.add}
            </Button>
          </div>
          <div role="alert" className="empty:hidden">
            <FieldError id="gear-name-error" message={error} />
          </div>
        </form>
        {typed.length > 0 && (
          <Chips
            names={typed}
            onList={onList}
            onToggle={toggle}
            aria-label={words.typed}
          />
        )}
        {offered.length > 0 && (
          <section aria-labelledby="gear-often" className="grid gap-3">
            <div>
              <h3 id="gear-often" className="font-semibold">
                {words.often}
              </h3>
              <p className="text-sm text-muted-foreground">{words.oftenWhy}</p>
            </div>
            <Chips
              names={offered}
              onList={onList}
              onToggle={toggle}
              aria-labelledby="gear-often"
            />
          </section>
        )}
        <LiveRegion message={message} />
      </div>
    </ResponsiveDialog>
  )
}

/** What is on the list is filled in, as the club's parts in PartsChips. */
function Chips({
  names,
  onList,
  onToggle,
  ...label
}: {
  names: string[]
  onList: string[]
  onToggle: (name: string) => void
} & Pick<AriaAttributes, "aria-label" | "aria-labelledby">) {
  const value = names.filter((name) => onList.includes(name))
  return (
    <ToggleGroup
      multiple
      value={value}
      onValueChange={(next: string[]) => {
        const changed = names.find(
          (name) => next.includes(name) !== value.includes(name)
        )
        if (changed) onToggle(changed)
      }}
      {...label}
      className="w-full flex-wrap"
    >
      {names.map((name) => (
        <ToggleGroupItem
          key={name}
          value={name}
          className="group h-auto min-h-11 max-w-full gap-2 border-foreground/25 px-4 py-2 text-left font-semibold whitespace-normal hover:border-foreground/50 aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary"
        >
          <Plus className="group-aria-pressed:hidden" aria-hidden="true" />
          <Check
            className="hidden group-aria-pressed:block"
            strokeWidth={3}
            aria-hidden="true"
          />
          {name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
