import {
  MapPin,
  MoreHorizontal,
  Pencil,
  Trash2,
  UserRoundPen,
} from "lucide-react"
import { useRef, type Ref } from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { GearThingDto } from "@/contracts/api"
import type { GearTools } from "@/pages/show/gear/gear-tools"
import { useTexts } from "@/texts"

/** For admins: what else can be done with a thing. */
export function GearMenu({
  thing,
  tools: { actions, editNote },
  ref,
  onChangePeople,
}: {
  thing: GearThingDto
  tools: GearTools
  /** The button. */
  ref?: Ref<HTMLButtonElement>
  /** Where the row has no button of its own for it. */
  onChangePeople?: () => void
}) {
  const t = useTexts("show")
  const words = t.gear
  const wantsPeople = useRef(false)
  return (
    <DropdownMenu
      // The list of people opens once the menu has given the focus back, or it would lose it at once.
      onOpenChangeComplete={(open) => {
        if (open || !wantsPeople.current) return
        wantsPeople.current = false
        onChangePeople?.()
      }}
    >
      <DropdownMenuTrigger
        render={
          <Button
            ref={ref}
            data-more=""
            variant="ghost"
            size="icon-sm"
            aria-label={t.common.moreFor({ name: thing.name })}
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {onChangePeople && (
          <DropdownMenuItem
            onClick={() => {
              wantsPeople.current = true
            }}
          >
            <UserRoundPen />
            {words.changePeople}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => editNote(thing.name)}>
          <Pencil />
          {thing.note ? words.editNote : words.addNote}
        </DropdownMenuItem>
        <DropdownMenuCheckboxItem
          closeOnClick
          checked={thing.atVenue}
          onCheckedChange={(on) => actions.setAtVenue(thing, on)}
        >
          <MapPin />
          {words.atVenue}
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => actions.remove(thing)}>
          <Trash2 />
          {words.remove}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
