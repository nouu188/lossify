import { useEffect, useState, type FormEvent, type Ref } from "react"
import { Link } from "react-router-dom"

import { useAskToJoinMutation } from "@/app/api/endpoints/join-requests"
import { PartsChips } from "@/components/shared/parts-chips"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { JoinPreviewDto, MeDto } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { WithdrawButton } from "@/features/invitations/withdraw-button"
import { readDraft, useDraft } from "@/hooks/use-draft"
import { useFormat } from "@/hooks/use-format"
import { chatLinks } from "@/lib/chat-links"
import { inAppHere } from "@/lib/in-app-browser"
import { isApiError, problemMessage } from "@/lib/problem"
import { AccountLine } from "@/pages/public/account-line"
import { PublicPage } from "@/pages/public/public-page"
import { SignInBox } from "@/pages/public/sign-in-box"
import { useTexts } from "@/texts"

/** The page of the link in a public post: whoever opens it can only ask. It shows what the server says, nothing else. */
export function AskPage({
  code,
  info,
  ask,
  me,
  ended,
  stayOn,
  draftKey,
  titleRef,
}: {
  code: string
  info: JoinPreviewDto
  ask: NonNullable<JoinPreviewDto["ask"]>
  /** null: nobody is signed in. */
  me: MeDto | null
  /** The session ran out while they were here. */
  ended: boolean
  /** The address of this page. */
  stayOn: string
  draftKey: string
  titleRef: Ref<HTMLHeadingElement>
}) {
  const { invitations: words, signIn } = useTexts()
  const t = words.ask
  const { dayOf } = useFormat()
  const { workspaceId, workspaceName } = info
  const { open, request } = ask
  const page = { tab: t.tab, intro: t.intro, title: workspaceName, titleRef }

  if (!me) {
    // Inside another app the way out has to fit on a small phone, and it says what to do.
    const about = inAppHere() ? undefined : ended ? signIn.ended : t.lead
    return (
      <PublicPage {...page} lead={open ? about : t.closed}>
        {!open && <p className="text-pretty">{t.closedSignIn}</p>}
        <SignInBox
          address={chatLinks.join(code)}
          to={open ? "ask" : "lossify"}
        />
      </PublicPage>
    )
  }

  const account = <AccountLine email={me.user.email} stayOn={stayOn} />
  const goOn = me.memberships.length > 0 && (
    <Button
      variant="outline"
      className="justify-self-start pointer-coarse:min-h-11"
      nativeButton={false}
      render={<Link to="/app" />}
    >
      {words.dead.goOn}
    </Button>
  )
  if (request && request.askAgainAt === null)
    return (
      <PublicPage {...page} intro={t.waiting} lead={t.waitingWhy}>
        <div className="flex flex-wrap gap-2">
          <WithdrawButton
            request={{ id: request.id, workspaceId, workspaceName }}
          />
          {goOn}
        </div>
        {account}
      </PublicPage>
    )

  if (request?.askAgainAt || !open)
    return (
      <PublicPage
        {...page}
        lead={
          request?.askAgainAt
            ? t.declined({ day: dayOf(request.askAgainAt) })
            : t.closed
        }
      >
        {goOn}
        {account}
      </PublicPage>
    )

  return (
    <PublicPage {...page}>
      <AskForm code={code} parts={ask.parts} draftKey={draftKey} />
      {account}
    </PublicPage>
  )
}

interface Asked {
  capabilities: string[]
  note: string
}

function AskForm({
  code,
  parts,
  draftKey,
}: {
  code: string
  /** The club's voices and instruments. */
  parts: string[]
  draftKey: string
}) {
  const { invitations, welcome } = useTexts()
  const t = invitations.ask
  const [ask, { isLoading }] = useAskToJoinMutation()
  const [failure, setFailure] = useState<unknown>(null)
  const [values, setValues] = useState<Asked>(
    () => readDraft<Asked>(draftKey) ?? { capabilities: [], note: "" }
  )
  const { capabilities, note } = values
  useDraft(draftKey, values, capabilities.length > 0 || note !== "")
  useEffect(() => {
    // "You need a connection" is not true any more. What else went wrong stays there.
    const goOn = () =>
      setFailure((old: unknown) =>
        isApiError(old) && old.offline ? null : old
      )
    window.addEventListener("online", goOn)
    return () => window.removeEventListener("online", goOn)
  }, [])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (isLoading) return
    setFailure(null)
    try {
      await ask({
        code,
        body: { capabilities, note: note.trim() || null },
      }).unwrap()
    } catch (error) {
      setFailure(error)
    }
  }

  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-6"
      onSubmit={(event) => void onSubmit(event)}
    >
      {parts.length > 0 && (
        <div className="grid gap-3">
          <div>
            <h2 className="font-semibold">{welcome.parts}</h2>
            <p className="mt-1 text-pretty text-muted-foreground">
              {t.partsHint}
            </p>
          </div>
          <PartsChips
            parts={parts}
            value={capabilities}
            label={welcome.parts}
            onChange={(chosen) => setValues({ note, capabilities: chosen })}
          />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="ask-note">{t.noteLabel}</Label>
        <Input
          id="ask-note"
          value={note}
          placeholder={t.noteExample}
          maxLength={LIMITS.replyNoteMax}
          onChange={(event) =>
            setValues({ capabilities, note: event.target.value })
          }
        />
      </div>
      <div className="grid gap-3">
        <p className="text-sm text-pretty text-muted-foreground">
          {t.data({
            link: (words) => (
              <Link
                to="/privacy"
                className="font-medium text-foreground underline underline-offset-4"
              >
                {words}
              </Link>
            ),
          })}
        </p>
        {failure !== null && (
          <p role="alert" className="text-destructive-text">
            {problemMessage(failure, t.failed)}
          </p>
        )}
        <PendingButton
          type="submit"
          size="lg"
          pending={isLoading}
          pendingLabel={t.sending}
        >
          {t.send}
        </PendingButton>
      </div>
    </form>
  )
}
