import { useEffect, useRef, useState } from "react"

import { useAddMembersByEmailMutation } from "@/app/api/endpoints/workspace"
import { PendingButton } from "@/components/shared/pending-button"
import { FieldError } from "@/components/states/field-error"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { discardDraft, readDraft, writeDraft } from "@/hooks/use-draft"
import type { AddMembersResultDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import { finishedWords, parseEmails } from "@/pages/club/people/parse-emails"
import { useTexts } from "@/texts"

type Skipped = AddMembersResultDto["skipped"]
const skippedAs = (reason: Skipped[number]["reason"], skipped: Skipped) =>
  skipped.filter((s) => s.reason === reason).map((s) => s.email)
/** What was done: how many are invited now, and who was here already. */
const outcomeOf = ({ added, skipped }: AddMembersResultDto) => ({
  added: added.length,
  members: skippedAs("already-member", skipped),
  invited: skippedAs("already-invited", skipped),
})

/** Paste addresses, see which are ready, add them. */
export function AddByEmail({ wid }: { wid: string }) {
  const draftKey = `club-emails-${wid}`
  const { common, people } = useTexts("club")
  const t = people.byEmail
  const [text, setText] = useState(() => readDraft<string>(draftKey) ?? "")
  const [failure, setFailure] = useState<unknown>()
  /** Nobody is told off for a word they are still typing, until they press Add. */
  const [asked, setAsked] = useState(false)
  /** What was done with the good addresses, while others still need a fix. */
  const [soFar, setSoFar] = useState<ReturnType<typeof outcomeOf>>()
  const [addMembers, { isLoading }] = useAddMembersByEmailMutation()
  const field = useRef<HTMLTextAreaElement>(null)
  const { valid, invalid } = parseEmails(text)
  const wrong = asked ? invalid : parseEmails(finishedWords(text)).invalid
  const nothing = asked && valid.length === 0 && invalid.length === 0
  const problem = failure
    ? problemMessage(failure, common.nobodyAdded)
    : nothing
      ? t.none
      : wrong.length > 0
        ? [soFar && t.soFar(soFar), t.misspelled(wrong)]
            .filter(Boolean)
            .join(" ")
        : undefined

  useEffect(() => {
    if (text.trim() === "") discardDraft(draftKey)
    else writeDraft(draftKey, text)
  }, [draftKey, text])

  const add = async () => {
    setAsked(true)
    setFailure(undefined)
    setSoFar(undefined)
    if (valid.length === 0) return field.current?.focus()
    try {
      const outcome = outcomeOf(
        await addMembers({ wid, body: { emails: valid } }).unwrap()
      )
      // Addresses that need a fix stay in the field. A message at the edge of a phone would cover them.
      setText(invalid.join(", "))
      setAsked(invalid.length > 0)
      if (invalid.length > 0) return setSoFar(outcome)
      notify.success(
        outcome.added > 0 ? t.added(outcome.added) : t.nobodyNew,
        t.skipped(outcome) || undefined
      )
    } catch (error) {
      if (!notify.refused(error, common.nobodyAdded)) setFailure(error)
    }
  }

  return (
    <section id="by-email" tabIndex={-1} className="outline-none">
      <h2 className="font-poster text-section">{common.addByEmail}</h2>
      <p className="mt-1 text-pretty text-muted-foreground">{t.text}</p>
      <div className="mt-4 grid gap-1.5">
        <Label htmlFor="emails">{t.label}</Label>
        <Textarea
          ref={field}
          id="emails"
          rows={4}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setAsked(false)
            setFailure(undefined)
            setSoFar(undefined)
          }}
          placeholder={t.example}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={problem ? true : undefined}
          aria-describedby="emails-status"
        />
        <div id="emails-status" aria-live="polite" className="wrap-anywhere">
          <FieldError message={problem} />
        </div>
      </div>
      <PendingButton
        className="mt-2"
        variant="outline"
        pending={isLoading}
        pendingLabel={common.adding}
        onClick={() => void add()}
      >
        {valid.length > 0 ? t.add(valid.length) : common.addPeople}
      </PendingButton>
    </section>
  )
}
