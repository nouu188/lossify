import { useState } from "react"
import { Link } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { CoverThumb } from "@/components/shared/cover-thumb"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import type { ListedMemberDto, SpaceSummaryDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import { useAddPeople } from "@/pages/show/people/use-add-people"
import { useTexts } from "@/texts"

/** Pick a show and they are in it: one tap, no second question. Mounted only while open. */
export function AddToShowDialog({
  people,
  shows,
  onClose,
  onAdded,
  fallbackFocus,
}: {
  people: ListedMemberDto[]
  /** Still ahead, and run by the reader. */
  shows: SpaceSummaryDto[]
  onClose: () => void
  onAdded: () => void
  /** Those who were added may leave the list, and the button that opened this goes with them. */
  fallbackFocus: () => HTMLElement | null
}) {
  const { common, people: texts } = useTexts("club")
  const t = texts.addToShow
  const { isClubAdmin } = useSession()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>()

  const add = async (addThem: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setFailure(undefined)
    try {
      await addThem()
      onAdded()
      onClose()
    } catch (error) {
      if (!notify.refused(error, common.nobodyAdded)) setFailure(error)
    }
    setBusy(false)
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={
        people.length === 1 ? t.title(people[0]) : t.titleMany(people.length)
      }
      description={shows.length > 0 ? t.text : undefined}
      fallbackFocus={fallbackFocus}
      footer={
        <Button variant="outline" onClick={onClose}>
          {common.cancel}
        </Button>
      }
    >
      {failure !== undefined && (
        <p role="alert" className="mb-2 text-sm text-destructive-text">
          {problemMessage(failure, common.nobodyAdded)}
        </p>
      )}
      {shows.length > 0 ? (
        <ul aria-busy={busy}>
          {shows.map((show) => (
            <li key={show.id}>
              <ShowChoice show={show} people={people} onAdd={add} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid justify-items-start gap-3 py-2">
          <p>{t.noneAhead}</p>
          {isClubAdmin && (
            <Button
              nativeButton={false}
              render={<Link to="/app/shows?new=1" />}
            >
              {common.newShow}
            </Button>
          )}
        </div>
      )}
    </ResponsiveDialog>
  )
}

function ShowChoice({
  show,
  people,
  onAdd,
}: {
  show: SpaceSummaryDto
  people: ListedMemberDto[]
  onAdd: (addThem: () => Promise<void>) => Promise<void>
}) {
  const { addToShow: t } = useTexts("club").people
  const format = useFormat()
  const { add, offerUndo } = useAddPeople(show)
  const already = people.filter((p) => p.showIds.includes(show.id)).length
  const allIn = already === people.length
  return (
    <button
      type="button"
      disabled={allIn}
      onClick={() =>
        void onAdd(async () => offerUndo(await add(people.map((p) => p.id))))
      }
      className="-mx-2 flex min-h-16 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors duration-(--duration-fast) hover:bg-muted disabled:hover:bg-transparent"
    >
      <CoverThumb cover={show.cover} className={allIn ? "opacity-60" : ""} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{show.name}</span>
        <span className="block text-sm text-pretty text-muted-foreground">
          {allIn
            ? people.length === 1
              ? t.alreadyIn
              : t.allAlreadyIn
            : t.show({
                date: format.dayOf(show.eventAt),
                members: show.memberCount,
                already,
              })}
        </span>
      </span>
    </button>
  )
}
