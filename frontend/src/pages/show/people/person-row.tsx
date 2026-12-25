import { ChevronDown } from "lucide-react"
import { useEffect, useId, useRef } from "react"
import { useLocation } from "react-router-dom"

import { MemberAvatar } from "@/components/shared/member-avatar"
import { Badge } from "@/components/ui/badge"
import type { SpaceMemberDto } from "@/contracts/api"
import { useLanding } from "@/hooks/use-open-row"
import { useArrival } from "@/hooks/use-view-params"
import { cn } from "@/lib/utils"
import type { PeopleContext } from "@/pages/show/people/people-context"
import { inLineup, type PersonSong } from "@/pages/show/people/people-model"
import { PersonDetails } from "@/pages/show/people/person-details"
import { useTexts } from "@/texts"

/** One person: what they can play, how many songs they are on. The whole row opens everything else underneath. */
export function PersonRow({
  person,
  songs,
  context,
  open,
  onToggle,
}: {
  person: SpaceMemberDto
  /** Null while the songs are still loading. */
  songs: PersonSong[] | null
  context: PeopleContext
  open: boolean
  onToggle: (button: Element) => void
}) {
  const t = useTexts("show")
  const words = t.people.row
  const panelId = useId()
  const row = useLanding<HTMLLIElement>(open)
  const name = useRef<HTMLButtonElement>(null)
  const count = songs && inLineup(songs).length

  // Somebody was looked up: the keyboard goes on from their name, Tab leads into what is open.
  const { key } = useLocation()
  const lands = useArrival() && open
  useEffect(() => {
    // On a phone it would only draw a frame around them.
    if (lands && !window.matchMedia("(pointer: coarse)").matches)
      name.current?.focus({ preventScroll: true })
  }, [lands, key])

  const close = () => {
    if (!name.current) return
    onToggle(name.current)
    name.current.focus()
  }

  return (
    <li ref={row}>
      <div className="@container/person">
        {/* Very large text: the words wrap, and the number of songs moves under them. */}
        <div className="group/row relative flex min-h-16 items-center gap-3 py-2 @max-[18rem]/person:flex-wrap @max-[18rem]/person:items-start @max-[18rem]/person:gap-y-1">
          <MemberAvatar
            name={person.name}
            avatarUrl={person.avatarUrl}
            size="lg"
          />
          <div className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-center md:gap-6 @max-[18rem]/person:wrap-break-word @max-[18rem]/person:[&_.truncate]:whitespace-normal">
            <div className="flex flex-wrap items-center gap-x-2">
              <button
                ref={name}
                type="button"
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                onClick={(event) => onToggle(event.currentTarget)}
                className={cn(
                  "max-w-full text-left font-semibold outline-none group-hover/row:underline before:absolute before:inset-0 before:rounded-lg focus-visible:before:outline-2 focus-visible:before:outline-ring",
                  open ? "wrap-anywhere" : "truncate"
                )}
              >
                {person.name}
              </button>
              {person.memberId === context.meId && (
                <span className="text-sm text-muted-foreground">
                  {words.you}
                </span>
              )}
              {person.role === "admin" && (
                <Badge
                  variant="secondary"
                  className="h-auto min-h-6 max-w-full shrink whitespace-normal"
                >
                  {words.admin}
                </Badge>
              )}
            </div>
            <p
              className={cn(
                "text-sm text-muted-foreground",
                open ? "text-pretty" : "truncate"
              )}
            >
              {person.isInvited
                ? words.invited({ parts: person.capabilities })
                : person.capabilities.join(", ") || words.noParts}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 @max-[18rem]/person:basis-full @max-[18rem]/person:justify-end">
            <span
              className={cn(
                "min-w-16 text-right text-sm md:min-w-24",
                count === 0 && "text-muted-foreground"
              )}
            >
              {count !== null &&
                words.songs({ songs: count, isOver: context.isOver })}
            </span>
            <ChevronDown
              className={cn(
                "size-5 shrink-0 text-muted-foreground transition-transform duration-(--duration-spring) ease-(--ease-spring)",
                open && "rotate-180"
              )}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
      {open && (
        <PersonDetails
          id={panelId}
          person={person}
          songs={songs}
          context={context}
          onClose={close}
          nameButton={name}
        />
      )}
    </li>
  )
}
