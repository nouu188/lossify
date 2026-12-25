import { UserRoundPen } from "lucide-react"
import { useId, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import type { GearThingDto } from "@/contracts/api"
import { withNoteBehind } from "@/lib/gear"
import { GearMenu } from "@/pages/show/gear/gear-menu"
import { GearPicker } from "@/pages/show/gear/gear-picker"
import type { GearTools } from "@/pages/show/gear/gear-tools"
import { useTexts } from "@/texts"

/**
 * On the day, for admins: a box to tick once the thing is there. Everything left of the buttons is the target, because it
 * is used standing, with one hand.
 */
export function GearDayRow({
  thing,
  tools,
}: {
  thing: GearThingDto
  tools: GearTools
}) {
  const { gear: words } = useTexts("show")
  const whoId = useId()
  const menu = useRef<HTMLButtonElement>(null)
  const [picking, setPicking] = useState(false)
  const people = thing.bringers.map(({ memberId, answer }) => {
    const name = tools.nameOf(memberId)
    return thing.isHere || answer === "yes"
      ? name
      : `${name} (${words.says[answer ?? "none"]})`
  })
  return (
    <li className="flex items-center gap-1">
      <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-lg py-2">
        <Checkbox
          className="size-6 [&_svg]:size-4.5"
          checked={thing.isHere}
          aria-label={words.tick({ thing: thing.name })}
          aria-describedby={whoId}
          onCheckedChange={(on: boolean) => tools.actions.tick(thing, on)}
        />
        <span className="min-w-0">
          <span className="block font-semibold wrap-anywhere">
            {withNoteBehind(thing)}
          </span>
          <span
            id={whoId}
            className="block text-sm wrap-anywhere text-muted-foreground"
          >
            {thing.isOpen && (
              <span className="font-medium text-warning-text">
                {thing.bringers.some((b) => b.answer !== "no")
                  ? words.oneMore
                  : words.nobody}
              </span>
            )}{" "}
            {thing.atVenue ? words.atVenue : people.join(", ")}
          </span>
        </span>
      </label>
      <div className="-mr-2 flex shrink-0 items-center">
        {thing.isOpen && (
          <GearPicker
            thing={thing}
            ranked={[]}
            tools={tools}
            trigger={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={words.choose({ thing: thing.name })}
              >
                <UserRoundPen aria-hidden="true" />
              </Button>
            }
          />
        )}
        <GearMenu
          ref={menu}
          thing={thing}
          tools={tools}
          onChangePeople={thing.isOpen ? undefined : () => setPicking(true)}
        />
        {picking && (
          <GearPicker
            thing={thing}
            ranked={[]}
            tools={tools}
            from={{ button: menu, onClosed: () => setPicking(false) }}
          />
        )}
      </div>
    </li>
  )
}
