import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useTexts } from "@/texts"

export type TextSize = "small" | "medium" | "large"

export interface SetlistOptionValues {
  textSize: TextSize
  people: boolean
  keys: boolean
  tempo: boolean
  notes: boolean
}

const SIZES: TextSize[] = ["small", "medium", "large"]
const SHOWN = ["people", "keys", "tempo", "notes"] as const

/** What the sheet shows. The same choices apply on screen, on paper and in the copied text. */
export function SetlistOptions({
  value,
  onChange,
}: {
  value: SetlistOptionValues
  onChange: (change: Partial<SetlistOptionValues>) => void
}) {
  const { options: t } = useTexts("show").setlist
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <p id="setlist-text-size" className="text-sm font-semibold">
          {t.textSize}
        </p>
        <ToggleGroup
          aria-labelledby="setlist-text-size"
          variant="segmented"
          spacing={1}
          value={[value.textSize]}
          onValueChange={([size]) =>
            size && onChange({ textSize: size as TextSize })
          }
        >
          {SIZES.map((size) => (
            <ToggleGroupItem key={size} value={size} size="sm">
              {t.sizes[size]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="grid gap-1">
        <p className="text-sm font-semibold">{t.show}</p>
        {SHOWN.map((name) => (
          <label
            key={name}
            className="flex min-h-9 cursor-pointer items-center justify-between gap-4 pointer-coarse:min-h-11"
          >
            {t[name]}
            <Switch
              checked={value[name]}
              onCheckedChange={(checked) => onChange({ [name]: checked })}
            />
          </label>
        ))}
      </div>
    </div>
  )
}
