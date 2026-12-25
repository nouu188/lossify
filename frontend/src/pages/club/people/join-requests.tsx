import { MoreHorizontal, UserPlus } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { useAnswerRequestsMutation } from "@/app/api/endpoints/join-requests"
import { FoldButton } from "@/components/charts/fold-button"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { CopyButton } from "@/components/shared/copy-button"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type {
  AnswerRequestsInput,
  AskLinkDto,
  JoinRequestDto,
  ListedMemberDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { chatLinks } from "@/lib/chat-links"
import { notify } from "@/lib/notify"
import { isBecause, problemMessage } from "@/lib/problem"
import { AddToShowDialog } from "@/pages/club/people/add-to-show-dialog"
import { RequestRow } from "@/pages/club/people/request-row"
import { sortShows } from "@/pages/shows/sort-shows"
import { useTexts } from "@/texts"

const FOLDED = 12
const MENU_ITEM = "pointer-coarse:min-h-11"
/** Longer than a menu or a dialog takes to close and hand the focus back to a button that no longer exists. */
const CLOSED_MS = 250

const acceptId = (request: JoinRequestDto) => `accept-${request.id}`

/**
 * Who has asked to join, and what a club admin says to it. Nothing when nobody waits. Whoever was accepted stays under
 * the rows as long as the page is open: Lossify tells them nothing, so there is a message to take along.
 */
export function JoinRequests({
  wid,
  clubName,
  requests,
  ask: link,
  members,
  shows,
  onPost,
}: {
  wid: string
  clubName: string
  /** Oldest first. */
  requests: JoinRequestDto[]
  ask: AskLinkDto | null
  members: ListedMemberDto[]
  shows: SpaceSummaryDto[]
  onPost: () => void
}) {
  const { copied, people } = useTexts("club")
  const t = people.requests
  const { upcoming } = sortShows(shows, useNow(), useFormat().timeZone)
  const [answerRequests] = useAnswerRequestsMutation()
  /** The ids that an answer is on its way for. */
  const [busy, setBusy] = useState<string[]>([])
  const [failure, setFailure] = useState<unknown>(null)
  const [accepted, setAccepted] = useState<{ id: string; name: string }[]>([])
  /** Exactly those the question named, also when more have asked since. */
  const [asked, setAsked] = useState<JoinRequestDto[]>([])
  const [asking, setAsking] = useState<"accept" | "decline" | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [adding, setAdding] = useState(false)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  const alert = useRef<HTMLParagraphElement>(null)
  const goOnAfter = useFocusAfterAnswer(requests, () => doneHeading.current)

  // A row far down may have caused it.
  useEffect(() => {
    if (failure) alert.current?.scrollIntoView({ block: "nearest" })
  }, [failure])

  const unmarked = requests.filter((request) => !request.mark)
  const ask = (how: "accept" | "decline", people: JoinRequestDto[]) => {
    setAsked(people)
    setAsking(how)
  }
  const shown = showAll ? requests : requests.slice(0, FOLDED)
  /** Of those the question is about: how many it has to name, because nobody sees them. */
  const folded = asked.filter((request) => !shown.includes(request)).length
  const newMembers = members.filter((member) =>
    accepted.some(({ id }) => id === member.id)
  )

  /** Null when nothing was saved. Else those it still concerned. */
  const answer = async (
    people: JoinRequestDto[],
    how: AnswerRequestsInput["answer"]
  ) => {
    const ids = people.map(({ id }) => id)
    setFailure(null)
    setBusy((now) => [...now, ...ids])
    goOnAfter(ids)
    try {
      const result = await answerRequests({ wid, ids, answer: how }).unwrap()
      const late = ids.length - result.ids.length
      if (late > 0) notify.error(t.changed(late))
      return {
        people: people.filter(({ id }) => result.ids.includes(id)),
        memberIds: result.memberIds,
      }
    } catch (error) {
      if (isBecause(error, "club/max-people")) setFailure(error)
      else
        notify.failed(error, t.failed, {
          retry: () => void (how === "accept" ? accept : decline)(people),
        })
      return null
    } finally {
      setBusy((now) => now.filter((id) => !ids.includes(id)))
    }
  }

  const accept = async (people: JoinRequestDto[]) => {
    const done = await answer(people, "accept")
    setAsking(null)
    if (!done || done.people.length === 0) return
    const names = done.people.map(({ name }) => name)
    // The box with what to do now can stand far below the rows that are left.
    notify.success(
      t.done(names),
      people.length < requests.length ? t.doneMore : undefined
    )
    setAccepted((now) => [
      ...now,
      ...done.memberIds.map((id, i) => ({ id, name: names[i] })),
    ])
  }

  const decline = async (people: JoinRequestDto[]) => {
    const done = await answer(people, "decline")
    setAsking(null)
    if (!done || done.people.length === 0) return
    notify.undo(
      t.declined(done.people.map(({ name }) => name)),
      () => void takeBack(done.people),
      t.declinedMore
    )
  }
  const takeBack = async (people: JoinRequestDto[]) => {
    const ids = people.map(({ id }) => id)
    try {
      const result = await answerRequests({
        wid,
        ids,
        answer: "wait",
      }).unwrap()
      const late = ids.length - result.ids.length
      if (late > 0) notify.error(t.changed(late))
    } catch (error) {
      notify.failed(error, t.failed, { retry: () => void takeBack(people) })
    }
  }

  if (requests.length === 0 && accepted.length === 0) return null

  return (
    <section id="requests" tabIndex={-1} className="outline-none">
      {requests.length > 0 && (
        <>
          <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
            <h2 className="min-w-0 flex-1 basis-32 font-poster text-section">
              {t.title(requests.length)}
            </h2>
            <div className="flex items-center gap-3">
              {unmarked.length > 1 && (
                <Button
                  size="sm"
                  // With large text it takes two lines, not the room of the menu.
                  className="shrink pointer-coarse:min-h-11"
                  onClick={() => ask("accept", unmarked)}
                >
                  {t.acceptAll(unmarked.length)}
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      className="-mx-2"
                      aria-label={t.more}
                    />
                  }
                >
                  <MoreHorizontal aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem className={MENU_ITEM} onClick={onPost}>
                    {people.post.open}
                  </DropdownMenuItem>
                  {requests.length > 1 && (
                    <DropdownMenuItem
                      className={MENU_ITEM}
                      onClick={() => ask("decline", requests)}
                    >
                      {t.declineAll(requests.length)}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {failure !== null && (
            <p
              ref={alert}
              role="alert"
              className="mt-2 scroll-mt-20 text-pretty text-destructive-text"
            >
              {problemMessage(failure, t.failed)}
            </p>
          )}
          <ul className="mt-2 divide-y divide-border/60">
            {shown.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                acceptId={acceptId(request)}
                pending={busy.includes(request.id)}
                onAccept={() => void accept([request])}
                onDecline={() => void decline([request])}
              />
            ))}
          </ul>
          {requests.length > FOLDED && (
            <FoldButton
              open={showAll}
              all={t.showAll(requests.length)}
              onChange={setShowAll}
            />
          )}
        </>
      )}

      {accepted.length > 0 && (
        <div className="rounded-xl bg-muted p-4 not-first:mt-4">
          <h3
            ref={doneHeading}
            tabIndex={-1}
            className="font-semibold outline-none"
          >
            {t.done(accepted.map(({ name }) => name))}
          </h3>
          <p className="mt-1 max-w-prose text-pretty">{t.doneText}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {link && (
              // Copied on a phone too, like the post it goes under.
              <CopyButton
                label={t.copyResult}
                text={copied.result({
                  club: clubName,
                  link: chatLinks.join(link.code),
                })}
                className="bg-background pointer-coarse:min-h-11"
              />
            )}
            {upcoming.length > 0 && newMembers.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="bg-background pointer-coarse:min-h-11"
                onClick={() => setAdding(true)}
              >
                <UserPlus data-icon="inline-start" aria-hidden="true" />
                {people.list.addToShow}
              </Button>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={asking === "accept"}
        onOpenChange={(open) => !open && setAsking(null)}
        title={t.allQuestion(asked.length)}
        description={t.allText({
          folded,
          marked: requests.length - unmarked.length,
        })}
        confirmLabel={t.acceptAll(asked.length)}
        cancelLabel={t.notNow}
        pending={asked.some(({ id }) => busy.includes(id))}
        finalFocus={() => doneHeading.current}
        onConfirm={() => void accept(asked)}
      />
      <ConfirmDialog
        open={asking === "decline"}
        onOpenChange={(open) => !open && setAsking(null)}
        title={t.declineQuestion(asked.length)}
        description={t.declineText({ folded })}
        confirmLabel={t.declineAll(asked.length)}
        cancelLabel={t.keep}
        pending={asked.some(({ id }) => busy.includes(id))}
        onConfirm={() => void decline(asked)}
      />
      {adding && (
        <AddToShowDialog
          people={newMembers}
          shows={upcoming}
          onClose={() => setAdding(false)}
          onAdded={() => undefined}
          fallbackFocus={() => doneHeading.current}
        />
      )}
    </section>
  )
}

/**
 * An answered row takes the pressed button with it. The keyboard goes on with the next row, else where it says who was
 * accepted, else with the members. The answer says which rows go.
 */
function useFocusAfterAnswer(
  requests: JoinRequestDto[],
  done: () => HTMLElement | null
) {
  const next = useRef<string | null>(null)
  const answered = useRef(false)
  const getDone = useRef(done)
  const { length } = requests
  const before = useRef(length)

  useEffect(() => {
    getDone.current = done
  })
  useEffect(() => {
    const shrank = length < before.current
    before.current = length
    if (!shrank || !answered.current) return
    answered.current = false
    const goOn = () => {
      if (document.activeElement !== document.body) return
      const target =
        (next.current && document.getElementById(next.current)) ||
        getDone.current() ||
        document.querySelector<HTMLElement>("#members h2")
      target?.focus({ preventScroll: true })
    }
    goOn()
    const timer = window.setTimeout(goOn, CLOSED_MS)
    return () => window.clearTimeout(timer)
  }, [length])

  return (ids: string[]) => {
    const last = requests.findLastIndex(({ id }) => ids.includes(id))
    const following =
      requests.slice(last + 1).find(({ id }) => !ids.includes(id)) ??
      requests.findLast(({ id }) => !ids.includes(id))
    next.current = following ? acceptId(following) : null
    answered.current = true
  }
}
