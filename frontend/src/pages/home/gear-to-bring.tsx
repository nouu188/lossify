import { Backpack } from "lucide-react"
import { Link } from "react-router-dom"

import { GearAnswer } from "@/components/shared/gear-answer"
import { Button } from "@/components/ui/button"
import type { HomeThingDto } from "@/contracts/api"
import { useAnswerGear } from "@/hooks/use-answer-gear"
import { useFormat } from "@/hooks/use-format"
import { gearTime, withNoteBehind } from "@/lib/gear"
import type { GearToBring, ShowGear } from "@/pages/home/use-gear-to-bring"
import { useTexts } from "@/texts"

const listOf = (showId: string) => `/app/shows/${showId}/lineup/gear`

/** Right under the poster from the day before on: what to pack. `posterOf`: the show that the poster is about. */
export function GearSoon({
  gear: { soon },
  posterOf,
}: {
  gear: GearToBring
  posterOf?: string
}) {
  const words = useTexts().home.gear
  const format = useFormat()
  if (soon.length === 0) return null
  return (
    <ul className="mt-6 grid gap-4 max-md:mx-4">
      {soon.map(({ show: { space, gear }, things, daysLeft }) => (
        <li key={space.id} className="flex gap-3 rounded-xl bg-muted p-4">
          <Backpack className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-3">
            <p className="min-w-0 flex-1 basis-48 text-pretty wrap-anywhere">
              {(soon.length > 1 || space.id !== posterOf) && (
                <span className="block font-semibold">{space.name}</span>
              )}
              {words.bring({
                things: things.map(withNoteBehind),
                venue: space.venue,
                time: gearTime(format, gear.bringBy, space)?.time ?? null,
                days: daysLeft < 0 ? null : daysLeft,
              })}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="bg-background"
              nativeButton={false}
              render={<Link to={listOf(space.id)} />}
            >
              {words.list}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** "Can you bring it?", from the moment somebody has chosen the reader. */
export function GearQuestions({ gear }: { gear: GearToBring }) {
  const words = useTexts().home.gear
  if (gear.asked.length === 0) return null
  return (
    <section aria-labelledby="gear-to-bring">
      <h2 id="gear-to-bring" className="font-poster text-section">
        {words.title}
      </h2>
      <div className="mt-2 grid gap-6">
        {gear.asked.map((asked) => (
          <Questions key={asked.show.space.id} {...asked} gear={gear} />
        ))}
      </div>
    </section>
  )
}

function Questions({
  show,
  things,
  gear: { answerOf, remember },
}: ShowGear & { gear: GearToBring }) {
  const words = useTexts().home.gear
  const format = useFormat()
  const { space, gear } = show
  const answer = useAnswerGear(space)
  const save = async (
    thing: HomeThingDto,
    said: Parameters<typeof answer>[1]
  ) => {
    remember(show, thing, said)
    if (!(await answer(thing.name, said))) remember(show, thing, null)
  }
  return (
    <div>
      <h3 className="text-pretty text-muted-foreground">
        <Link
          to={listOf(space.id)}
          className="underline-offset-4 hover:underline"
        >
          {words.show({
            show: (
              <span className="font-semibold text-foreground">
                {space.name}
              </span>
            ),
            day: format.dayOf(space.eventAt),
            time: format.time(space.eventAt),
            venue: space.venue,
            by: gearTime(format, gear.bringBy, space),
          })}
        </Link>
      </h3>
      <ul className="mt-1 divide-y divide-border/60">
        {things.map((thing) => (
          <li
            key={thing.name}
            className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3"
          >
            <span className="min-w-0 flex-1 basis-40 font-medium wrap-anywhere">
              {withNoteBehind(thing)}
            </span>
            <GearAnswer
              thing={thing.name}
              mine={answerOf(show, thing)}
              onAnswer={(said) => void save(thing, said)}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** What the reader has promised for shows further away. Quiet, beside the rehearsals: there is nothing to do yet. */
export function GearLater({ gear: { later } }: { gear: GearToBring }) {
  const words = useTexts().home.gear
  const format = useFormat()
  if (later.length === 0) return null
  return (
    <section aria-labelledby="gear-later" className="text-pretty">
      <h2 id="gear-later" className="font-semibold">
        {words.title}
      </h2>
      <ul>
        {later.map(({ show: { space }, things }) => (
          <li key={space.id}>
            <Link
              to={listOf(space.id)}
              className="block py-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline pointer-coarse:py-3"
            >
              {words.later({
                show: space.name,
                day: format.dayOf(space.eventAt),
                things: things.map((thing) => thing.name),
              })}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
