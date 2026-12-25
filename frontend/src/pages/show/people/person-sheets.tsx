import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"

import { catchUp } from "@/app/api/base-api"
import {
  useLazyListSongsQuery,
  useListSongsQuery,
} from "@/app/api/endpoints/songs"
import { useLazyGetMemberImpactQuery } from "@/app/api/endpoints/spaces"
import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import type { SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { latePart } from "@/lib/late-part"
import { isRefusal } from "@/lib/problem"
import { ChoosePartsDialog } from "@/pages/show/people/choose-parts-dialog"
import { PersonSheetsContext } from "@/pages/show/people/use-person-sheets"
import { sayAlreadyGone, useRemoval } from "@/pages/show/people/use-removal"
import { useTexts } from "@/texts"

/** It fills places on the spot, so it brings the picker of people with it. */
const removeDialog = latePart(async () => {
  const code = await import("@/pages/show/people/remove-person-dialog")
  return code.RemovePersonDialog
})

/**
 * The sheets about one person of a show. They live around the list and not in a row, because the row may go while its
 * sheet is open: the person was removed, or no longer fits the filter.
 */
export function PersonSheets({
  space,
  members,
  heading,
  children,
}: {
  space: SpaceDto
  members: SpaceMemberDto[]
  /** Where the keyboard goes on when nobody is left. */
  heading: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  const t = useTexts("show")
  const dispatch = useAppDispatch()
  const { memberId: meId } = useSession()
  const { data: songs = [] } = useListSongsQuery(space.id)
  const [getSongs] = useLazyListSongsQuery()
  const [getImpact] = useLazyGetMemberImpactQuery()
  const { remove: removeNow, offerUndo } = useRemoval(space)
  const [removing, setRemoving] = useState<{
    person: SpaceMemberDto
    rehearsals: number
    gear: string[]
  } | null>(null)
  const { canManage } = space
  useEffect(() => {
    if (canManage) removeDialog.loadAhead()
  }, [canManage])
  const [choosingFor, setChoosingFor] = useState<SpaceMemberDto | null>(null)

  // When a row goes, the keyboard goes on with the person after it.
  const row = useRef<Element | null>(null)
  const neighbour = useRef<Element | null>(null)
  const noteRow = () => {
    row.current = document.activeElement?.closest("li") ?? null
    neighbour.current =
      row.current?.nextElementSibling ??
      row.current?.previousElementSibling ??
      null
  }
  const nextFocus = useCallback(
    () =>
      (neighbour.current?.isConnected &&
        neighbour.current.querySelector("button")) ||
      heading.current,
    [heading]
  )
  const sameRow = () =>
    (row.current?.isConnected && row.current.querySelector("button")) ||
    nextFocus()

  const remove = async (person: SpaceMemberDto) => {
    const { memberId, name } = person
    noteRow()
    try {
      const [impact] = await Promise.all([
        getImpact({ sid: space.id, memberId }).unwrap(),
        // The sheet says who else is on their parts.
        getSongs(space.id, true).unwrap(),
        removeDialog.get(),
      ])
      const rehearsals = impact.upcomingRehearsals.length
      const { gear } = impact
      if (impact.parts.length > 0 || rehearsals > 0 || gear.length > 0)
        return setRemoving({ person, rehearsals, gear })
      offerUndo(person, await removeNow(person))
      // Once the row is gone.
      window.setTimeout(() => nextFocus()?.focus())
    } catch (error) {
      if (sayAlreadyGone(t, error, name)) return
      notify.failed(error, t.people.remove.stillIn({ name }), {
        retry: () => void remove(person),
      })
      // It came from reading. Only a change that is refused loads the pages again by itself.
      if (isRefusal(error)) dispatch(catchUp())
    }
  }

  const chooseParts = (person: SpaceMemberDto) => {
    noteRow()
    setChoosingFor(person)
  }

  return (
    <PersonSheetsContext value={{ remove, chooseParts }}>
      {children}
      {removing && (
        <removeDialog.Part
          key={removing.person.memberId}
          person={removing.person}
          rehearsals={removing.rehearsals}
          gear={removing.gear}
          space={space}
          songs={songs}
          members={members}
          meId={meId}
          nextFocus={nextFocus}
          onClose={() => setRemoving(null)}
        />
      )}
      {choosingFor && (
        <ChoosePartsDialog
          key={choosingFor.memberId}
          spaceId={space.id}
          // The newest that is known: they may choose for themselves meanwhile.
          person={
            members.find((m) => m.memberId === choosingFor.memberId) ??
            choosingFor
          }
          fallbackFocus={sameRow}
          onClose={() => setChoosingFor(null)}
        />
      )}
    </PersonSheetsContext>
  )
}
