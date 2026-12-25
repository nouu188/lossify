import { useState } from "react"
import { Link } from "react-router-dom"

import {
  useAddMembersByEmailMutation,
  useGetWorkspaceQuery,
  useListMembersQuery,
} from "@/app/api/endpoints/workspace"
import { useSession } from "@/app/session/use-session"
import { CopyButton } from "@/components/shared/copy-button"
import { PendingButton } from "@/components/shared/pending-button"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { MemberDto } from "@/contracts/api"
import { chatLinks } from "@/lib/chat-links"
import { buildInvite, buildInviteRequest } from "@/lib/chat-messages"
import { adminsToAsk, workingLink } from "@/lib/invites"
import { notify } from "@/lib/notify"
import { fieldErrors, problemMessage } from "@/lib/problem"
import { asName } from "@/pages/show/people/add-people-order"
import { useTexts } from "@/texts"

/** Somebody who is not in the club cannot be in a show. What to do depends on who may invite people. */
export function InviteNewcomer({
  wid,
  showName,
  typed,
  onAdded,
}: {
  wid: string
  showName: string
  /** What was searched for without finding anybody: a name or an address. */
  typed: string
  onAdded: (member: MemberDto) => void
}) {
  const t = useTexts("show")
  const words = t.people.newcomer
  const { memberId, canInvite, isClubAdmin } = useSession()
  const club = useGetWorkspaceQuery(wid, { skip: !canInvite })
  const { data: people = [] } = useListMembersQuery(wid)
  const [byEmail, setByEmail] = useState(false)

  const isAddress = typed.includes("@")
  const newcomer = isAddress ? "" : asName(typed)
  const link = workingLink(club.data?.invite)
  const admins = adminsToAsk(people, memberId)
  const linkIsOff = canInvite && club.data !== undefined && !link
  const needsHelp = !isClubAdmin && (!canInvite || linkIsOff)

  return (
    <section className="grid gap-3 rounded-xl bg-secondary p-4 text-base">
      <div>
        <h3 className="font-semibold text-pretty break-words">
          {newcomer ? words.unknown({ name: newcomer }) : words.title}
        </h3>
        <p className="mt-0.5 text-sm text-pretty">
          {words.howTo({ hasLink: !linkIsOff, ask: needsHelp ? admins : [] })}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {link && (
          <CopyButton
            what={t.shared.send.invite}
            className="bg-background"
            text={buildInvite(t, {
              newcomer,
              clubName: club.data?.name ?? "",
              showName,
              link: chatLinks.join(link.code),
            })}
          />
        )}
        {isClubAdmin && linkIsOff && (
          <Button
            variant="outline"
            size="sm"
            className="bg-background"
            nativeButton={false}
            render={<Link to="/app/club/people#invite" />}
          >
            {words.turnOn}
          </Button>
        )}
        {needsHelp && admins.length > 0 && (
          <CopyButton
            what={t.shared.send.request}
            className="bg-background"
            text={buildInviteRequest(t, { admins, newcomer, showName })}
          />
        )}
        {canInvite && !byEmail && !isAddress && (
          <Button variant="ghost" size="sm" onClick={() => setByEmail(true)}>
            {t.common.addByEmail}
          </Button>
        )}
      </div>
      {canInvite && (byEmail || isAddress) && (
        <AddOneByEmail
          key={isAddress ? typed : ""}
          wid={wid}
          address={isAddress ? typed.trim() : ""}
          autoFocus={byEmail}
          onAdded={(member) => {
            setByEmail(false)
            onAdded(member)
          }}
        />
      )}
    </section>
  )
}

type Problem = "alreadyInvited" | "alreadyInClub" | { failure: unknown }

function AddOneByEmail({
  wid,
  address,
  autoFocus,
  onAdded,
}: {
  wid: string
  address: string
  autoFocus: boolean
  onAdded: (member: MemberDto) => void
}) {
  const [email, setEmail] = useState(address)
  const t = useTexts("show")
  const words = t.people.newcomer
  /** What to say, once it is clear in which language. */
  const [problem, setProblem] = useState<Problem>()
  const [addMembers, { isLoading }] = useAddMembersByEmailMutation()

  const add = async () => {
    setProblem(undefined)
    try {
      const { added, skipped } = await addMembers({
        wid,
        body: { emails: [email.trim()] },
      }).unwrap()
      if (added.length === 0)
        return setProblem(
          skipped[0]?.reason === "already-invited"
            ? "alreadyInvited"
            : "alreadyInClub"
        )
      notify.success(words.invited({ email: email.trim() }), words.invitedWhy)
      onAdded(added[0])
    } catch (failure) {
      if (!notify.refused(failure, words.failed)) setProblem({ failure })
    }
  }
  const error =
    typeof problem === "object"
      ? (fieldErrors(problem.failure)["emails.0"] ??
        problemMessage(problem.failure, words.failed))
      : problem && words[problem]

  return (
    <form
      noValidate
      className="grid gap-1.5"
      onSubmit={(event) => {
        event.preventDefault()
        void add()
      }}
    >
      <Label htmlFor="newcomer-email">{words.email}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="newcomer-email"
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            setProblem(undefined)
          }}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby="newcomer-email-error"
          className="min-w-40 flex-1 bg-background"
        />
        <PendingButton
          type="submit"
          variant="outline"
          className="bg-background"
          pending={isLoading}
          pendingLabel={t.common.adding}
          blocked={email.trim() === ""}
        >
          {t.common.add}
        </PendingButton>
      </div>
      <div id="newcomer-email-error" aria-live="polite">
        <FieldError message={error} />
      </div>
    </form>
  )
}
