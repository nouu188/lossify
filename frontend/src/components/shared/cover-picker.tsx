import type { ReactNode } from "react"
import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { Check, Shuffle } from "lucide-react"

import { CoverArt } from "@/components/shared/cover-art"
import { SheetCover } from "@/components/shared/sheet-cover"
import { Button } from "@/components/ui/button"
import type { Cover } from "@/contracts/api"
import { INKS, MOTIFS } from "@/contracts/constants"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

const pick = <T,>(options: readonly T[], not: T): T => {
  const others = options.filter((option) => option !== not)
  return others[Math.floor(Math.random() * others.length)]
}

/** The ring marks the choice; the focus outline sits just outside it, so both can be seen at once. */
const CHOICE =
  "relative flex cursor-pointer items-center justify-center rounded-cover ring-offset-2 ring-offset-background focus-visible:outline-offset-4 data-checked:ring-2 data-checked:ring-foreground"

/**
 * Colour and drawing of a printed cover. With `title` it also shows the whole cover, changing as you choose.
 * `idPrefix` keeps the group labels unique when a page has two pickers.
 */
export function CoverPicker({
  value,
  onChange,
  title,
  idPrefix,
}: {
  value: Cover
  onChange: (next: Cover) => void
  title?: string
  idPrefix: string
}) {
  const { cover: words } = useTexts().shared
  return (
    <div className="@container">
      <div className="grid gap-5 @md:grid-cols-[auto_minmax(0,1fr)] @md:gap-6">
        {title !== undefined && (
          <SheetCover
            cover={value}
            title={title}
            titleAs="p"
            className="mx-auto w-48"
          />
        )}
        <div className="grid content-start gap-4">
          <ChoiceGroup
            id={`${idPrefix}-ink`}
            label={words.colour}
            chosen={words.inks[value.ink]}
            value={value.ink}
            onChange={(ink) => onChange({ ...value, ink })}
            className="grid-cols-4 @md:grid-cols-8"
          >
            {INKS.map((ink) => (
              <Radio.Root
                key={ink}
                value={ink}
                aria-label={words.inks[ink]}
                data-ink={ink}
                className={cn(
                  CHOICE,
                  "h-8 bg-ink text-on-ink pointer-coarse:h-11"
                )}
              >
                <span
                  aria-hidden="true"
                  className="absolute right-0 bottom-0 h-full w-1/4 rounded-r-cover bg-pop"
                />
                <Radio.Indicator>
                  <Check
                    aria-hidden="true"
                    className="relative size-5"
                    strokeWidth={3}
                  />
                </Radio.Indicator>
              </Radio.Root>
            ))}
          </ChoiceGroup>
          <ChoiceGroup
            id={`${idPrefix}-motif`}
            label={words.drawing}
            chosen={words.motifs[value.motif]}
            value={value.motif}
            onChange={(motif) => onChange({ ...value, motif })}
            className="grid-cols-6"
          >
            {MOTIFS.map((motif) => (
              <Radio.Root
                key={motif}
                value={motif}
                aria-label={words.motifs[motif]}
                className={cn(CHOICE, "aspect-square")}
              >
                <CoverArt
                  cover={{ ink: value.ink, motif }}
                  className="size-full rounded-cover"
                />
                <Radio.Indicator className="absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background">
                  <Check
                    aria-hidden="true"
                    className="size-3.5"
                    strokeWidth={3}
                  />
                </Radio.Indicator>
              </Radio.Root>
            ))}
          </ChoiceGroup>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() =>
              onChange({
                ink: pick(INKS, value.ink),
                motif: pick(MOTIFS, value.motif),
              })
            }
          >
            <Shuffle data-icon="inline-start" aria-hidden="true" />
            {words.random}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ChoiceGroup<T extends string>({
  id,
  label,
  chosen,
  value,
  onChange,
  className,
  children,
}: {
  id: string
  label: string
  /** Name of the current choice, shown next to the label. */
  chosen: string
  value: T
  onChange: (next: T) => void
  className: string
  children: ReactNode
}) {
  return (
    <div>
      <p className="mb-2 flex gap-2 text-sm">
        <span id={id} className="font-medium">
          {label}
        </span>
        <span aria-hidden="true" className="text-muted-foreground">
          {chosen}
        </span>
      </p>
      <RadioGroup
        aria-labelledby={id}
        value={value}
        onValueChange={(next) => onChange(next as T)}
        className={cn("relative grid gap-2", className)}
      >
        {children}
      </RadioGroup>
    </div>
  )
}
