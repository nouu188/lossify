import { useCallback, useEffect, useRef, useState } from "react"

import { useListMembersQuery } from "@/app/api/endpoints/workspace"
import { useSession } from "@/app/session/use-session"
import { InkScope } from "@/components/shared/ink-scope"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { LiveRegion } from "@/components/states/live-region"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { givenName, nameApart } from "@/lib/names"
import { isSecondClick } from "@/lib/second-click"
import { FreeTimePanel } from "@/pages/availability/free-time-panel"
import type { ToFill } from "@/pages/availability/use-fill-free-time"
import { useTexts } from "@/texts"

/**
 * The board of the page Me, for somebody who cannot fill it in themselves. For several people it goes from one to the
 * next, or to whoever has just written in the group chat.
 */
export function FillFreeTimeDialog({
  people: asked,
  ink,
  fallbackFocus,
  week,
  open,
  onClose,
}: ToFill & { open: boolean; onClose: () => void }) {
  const { common, freeTime } = useTexts()
  const words = freeTime.fill
  const { workspaceId, seesMembers } = useSession()
  // For two people of one name, and for people who have not joined yet.
  const { data: members = [] } = useListMembersQuery(workspaceId ?? "", {
    skip: !workspaceId || !seesMembers,
  })
  const people = asked.map((person) => ({
    ...person,
    name: nameApart(person, members),
  }))
  const [at, setAt] = useState(0)
  const [filled, setFilled] = useState<string[]>([])
  const [message, setMessage] = useState("")
  const title = useRef<HTMLSpanElement>(null)
  const { memberId, name: calledBy } = asked[at]
  const { name } = people[at]
  const hasNext = at + 1 < people.length
  const heading = words.question({ name })

  const goTo = (n: number) => {
    setAt(n)
    setMessage(words.question(people[n]))
  }
  // Undo and "Put it back" take the word away again.
  const noteFilled = useCallback(
    (isFilled: boolean) =>
      setFilled((ids) =>
        ids.includes(memberId) === isFilled
          ? ids
          : isFilled
            ? [...ids, memberId]
            : ids.filter((id) => id !== memberId)
      ),
    [memberId]
  )

  // "Next person" is gone with the last one, and the focus with it.
  useEffect(() => {
    const dialog = title.current?.closest('[role="dialog"]')
    if (dialog && !dialog.contains(document.activeElement))
      title.current?.focus()
  }, [heading])

  return (
    <InkScope ink={ink}>
      <ResponsiveDialog
        open={open}
        onOpenChange={(isOpen) => !isOpen && onClose()}
        // Not on the first button, which clears the week.
        initialFocus={() => title.current}
        fallbackFocus={fallbackFocus}
        wide
        step={memberId}
        title={
          <span ref={title} tabIndex={-1} className="outline-none">
            {heading}
          </span>
        }
        // For everybody, or the board would stand higher from the second person on.
        description={words.howTo({
          name: givenName(calledBy),
          isInvited: members.some(
            (m) => m.id === memberId && m.status === "invited"
          ),
        })}
        footer={
          <>
            {people.length > 1 && (
              <Select value={at} onValueChange={(n) => n !== null && goTo(n)}>
                <SelectTrigger
                  aria-label={words.stepSpoken({
                    n: at + 1,
                    of: people.length,
                  })}
                  className="border-transparent bg-transparent text-muted-foreground max-sm:order-last max-sm:basis-full max-sm:justify-center sm:mr-auto sm:-ml-3 sm:w-auto dark:bg-transparent pointer-coarse:h-11"
                >
                  <span>{words.step({ n: at + 1, of: people.length })}</span>
                </SelectTrigger>
                <SelectContent>
                  {people.map((person, n) => (
                    <SelectItem key={person.memberId} value={n}>
                      {filled.includes(person.memberId)
                        ? words.done(person)
                        : person.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button variant={hasNext ? "outline" : "default"} onClick={onClose}>
              {common.done}
            </Button>
            {hasNext && (
              <Button
                onClick={(event) => {
                  if (!isSecondClick(event)) goTo(at + 1)
                }}
              >
                {words.next}
              </Button>
            )}
          </>
        }
        // The press that closes the list of names would close the sheet under it too.
        disablePointerDismissal
      >
        <LiveRegion message={message} />
        {/* A dark sheet is as light as the empty cells. They stand out from it as they do from a page. */}
        <div className="dark:[--muted:color-mix(in_oklab,var(--foreground)_8%,var(--popover))]">
          <FreeTimePanel
            key={memberId}
            person={people[at]}
            week={week}
            onFilled={noteFilled}
          />
        </div>
      </ResponsiveDialog>
    </InkScope>
  )
}
