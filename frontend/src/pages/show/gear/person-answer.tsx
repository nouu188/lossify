import { MemberAvatar } from "@/components/shared/member-avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { GearBringerDto, GearThingDto } from "@/contracts/api"
import { GEAR_ANSWERS } from "@/contracts/constants"
import { GEAR_ANSWER_ICONS } from "@/lib/gear"
import type { GearTools } from "@/pages/show/gear/gear-tools"
import { useTexts } from "@/texts"

/** For admins: who brings a thing and what they said. The name is a button to write down an answer given by voice. */
export function PersonAnswer({
  thing,
  bringer: { memberId, answer },
  tools: { members, nameOf, actions },
}: {
  thing: GearThingDto
  bringer: GearBringerDto
  tools: GearTools
}) {
  const { gear: words } = useTexts("show")
  const name = nameOf(memberId)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            // Filled: they are down for it. The names below that could be chosen have an outline.
            variant="secondary"
            // Round ends for one or two lines, corners when there are more.
            className="h-auto min-h-10 max-w-full justify-start gap-2 rounded-2xl py-1 pr-3.5 pl-2 text-left whitespace-normal"
          />
        }
      >
        <MemberAvatar
          name={name}
          avatarUrl={members.find((m) => m.memberId === memberId)?.avatarUrl}
          size="sm"
        />
        <span className="min-w-0 wrap-anywhere">
          {name}{" "}
          <span className="font-normal text-muted-foreground">
            {words.says[answer ?? "none"]}
          </span>
        </span>
        <span className="sr-only">, {words.writeDown}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        <DropdownMenuRadioGroup value={answer ?? "none"}>
          {GEAR_ANSWERS.map((said) => {
            const Icon = GEAR_ANSWER_ICONS[said]
            return (
              <DropdownMenuRadioItem
                key={said}
                value={said}
                closeOnClick
                onClick={() => {
                  if (said !== answer)
                    actions.writeDown(thing, { memberId, name }, said)
                }}
              >
                <Icon aria-hidden="true" />
                {words.answers[said]}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
