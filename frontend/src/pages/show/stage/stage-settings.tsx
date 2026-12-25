import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useFormat } from "@/hooks/use-format"
import type { Surface } from "@/pages/show/stage/stage-sheet"
import { useFullScreen } from "@/pages/show/stage/use-full-screen"
import { useTexts } from "@/texts"

export interface StageOptions {
  surface: Surface
  onlyMine: boolean
}

const ROW = "flex min-h-11 items-center justify-between gap-4"

function SwitchRow({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}) {
  return (
    <label className={`${ROW} cursor-pointer`}>
      <span>{children}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}

/** The few things a performer can change on stage. */
export function StageSettings({
  options,
  onChange,
  myCount,
  clockStartedAt,
  onStopClock,
}: {
  options: StageOptions
  onChange: (change: Partial<StageOptions>) => void
  /** How many songs the reader is on. */
  myCount: number
  clockStartedAt: number | null
  onStopClock: () => void
}) {
  const { stage: t } = useTexts("show")
  const format = useFormat()
  const fullScreen = useFullScreen()

  return (
    <div className="grid shrink-0 gap-1 border-b px-5 pb-4">
      {myCount > 0 && (
        <SwitchRow
          checked={options.onlyMine}
          onChange={(onlyMine) => onChange({ onlyMine })}
        >
          {t.onlyMine({
            songs: myCount,
            quiet: (words) => (
              <span className="text-muted-foreground">{words}</span>
            ),
          })}
        </SwitchRow>
      )}
      <div className={ROW}>
        <span id="stage-surface">{t.screen}</span>
        <ToggleGroup
          aria-labelledby="stage-surface"
          variant="segmented"
          spacing={1}
          // The usual grey is the colour of this sheet.
          className="data-[variant=segmented]:bg-foreground/8"
          value={[options.surface]}
          onValueChange={([surface]) =>
            surface && onChange({ surface: surface as Surface })
          }
        >
          <ToggleGroupItem value="dim">{t.dim}</ToggleGroupItem>
          <ToggleGroupItem value="colour">{t.colour}</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {fullScreen.supported && (
        <SwitchRow checked={fullScreen.active} onChange={fullScreen.toggle}>
          {t.fullScreen}
        </SwitchRow>
      )}
      {clockStartedAt !== null && (
        <div className={ROW}>
          {t.clockStarted({
            time: format.time(new Date(clockStartedAt).toISOString()),
          })}
          <Button variant="outline" onClick={onStopClock}>
            {t.stopClock}
          </Button>
        </div>
      )}
    </div>
  )
}
