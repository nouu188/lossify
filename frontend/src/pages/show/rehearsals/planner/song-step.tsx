import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { Link } from "react-router-dom"

import { CoverThumb } from "@/components/shared/cover-thumb"
import { FieldError } from "@/components/states/field-error"
import { Checkbox } from "@/components/ui/checkbox"
import type { SongDto } from "@/contracts/api"
import { peopleOnSong } from "@/contracts/logic"
import type { StepProps } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import { useTexts } from "@/texts"

/** First question: which songs, or everybody. Rows never move while you tick them. */
export function SongStep({
  spaceId,
  lineupSongs,
  timesBooked,
  beingChosen,
  castSize,
  removedCount,
  editing,
  values,
  change,
  errorFor,
}: StepProps & {
  spaceId: string
  lineupSongs: SongDto[]
  /** Song id → rehearsals it is in, apart from this one. */
  timesBooked: Map<string, number>
  /** Songs of other rehearsals that have no time yet. */
  beingChosen: ReadonlySet<string>
  castSize: number
  /** Picked songs that have left the lineup since. */
  removedCount: number
  /** Counts then leave out the rehearsal being edited, and say so. */
  editing: boolean
}) {
  const { songs: words } = useTexts("show").planner
  const error = errorFor("songIds")
  const toggle = (id: string, on: boolean) =>
    change({
      songIds: on
        ? [...values.songIds, id]
        : values.songIds.filter((other) => other !== id),
    })

  const detail = (song: SongDto) => {
    if (peopleOnSong(song.parts).length === 0) return words.nobodyOnIt
    const count = timesBooked.get(song.id) ?? 0
    const isChoosing = beingChosen.has(song.id)
    if (count === 0 && isChoosing) return words.choosing({ isOnly: true })
    const booked = editing ? words.bookedInOther(count) : words.bookedIn(count)
    return isChoosing
      ? `${booked}, ${words.choosing({ isOnly: false })}`
      : booked
  }

  return (
    <div className="grid gap-4">
      <RadioGroup
        aria-label={words.who}
        value={values.fullCast ? "all" : "songs"}
        onValueChange={(next) => change({ fullCast: next === "all" })}
        className="grid max-w-sm grid-cols-2 gap-1 rounded-xl bg-muted p-1"
      >
        <Choice value="songs">{words.pick}</Choice>
        <Choice value="all">{words.everyone}</Choice>
      </RadioGroup>

      {values.fullCast ? (
        <p className="text-pretty text-muted-foreground">
          {words.everyoneText(castSize)}
        </p>
      ) : lineupSongs.length === 0 ? (
        <p className="text-pretty text-muted-foreground">
          {words.noLineup({
            lineup: (text) => (
              <Link
                to={`/app/shows/${spaceId}/lineup`}
                className="font-semibold text-ink-text underline underline-offset-4"
              >
                {text}
              </Link>
            ),
          })}
        </p>
      ) : (
        <fieldset aria-describedby={error ? "songs-error" : undefined}>
          <legend className="sr-only">{words.fromLineup}</legend>
          <ul className="-mx-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {lineupSongs.map((song, i) => (
              <li key={song.id}>
                <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 transition-colors duration-(--duration-fast) hover:bg-muted has-data-checked:ink-tint">
                  <Checkbox
                    checked={values.songIds.includes(song.id)}
                    onCheckedChange={(on) => toggle(song.id, on)}
                    // Only the first one, to have somewhere to send the focus.
                    aria-invalid={error && i === 0 ? true : undefined}
                    className="size-5"
                  />
                  <CoverThumb cover={song.cover} size="sm" />
                  <span className="min-w-0">
                    <span className="block font-semibold wrap-anywhere">
                      {song.title}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {detail(song)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      {!values.fullCast && removedCount > 0 && (
        <p className="text-sm font-medium text-warning-text">
          {words.leftLineup(removedCount)}
        </p>
      )}
      <FieldError id="songs-error" message={error} className="text-sm" />
    </div>
  )
}

function Choice({ value, children }: { value: string; children: string }) {
  return (
    <Radio.Root
      value={value}
      className="flex min-h-10 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-semibold text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground pointer-coarse:min-h-11 data-checked:bg-card data-checked:text-foreground data-checked:shadow-sm dark:data-checked:bg-foreground/15"
    >
      {children}
    </Radio.Root>
  )
}
