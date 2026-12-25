import { useEffect, useRef, useState, type ReactNode, type Ref } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"

import { useGetMeQuery } from "@/app/api/endpoints/auth"
import { useDeleteClubMutation } from "@/app/api/endpoints/club"
import {
  useGetJoinPreviewQuery,
  useJoinWorkspaceMutation,
} from "@/app/api/endpoints/join"
import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { useSamePerson } from "@/app/session/use-same-person"
import { PendingButton } from "@/components/shared/pending-button"
import { StartingNote } from "@/components/states/starting-note"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import type { JoinPreviewDto, MeDto } from "@/contracts/api"
import { workspaceSelected } from "@/features/app-state/app-state-slice"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { discardDraft } from "@/hooks/use-draft"
import { chatLinks } from "@/lib/chat-links"
import { inAppHere } from "@/lib/in-app-browser"
import { notify } from "@/lib/notify"
import { isApiError, notTheirConnection, problemMessage } from "@/lib/problem"
import { AccountLine } from "@/pages/public/account-line"
import { AskPage } from "@/pages/public/ask-page"
import { useOwnEmptyClub } from "@/pages/public/own-empty-club"
import { PublicPage } from "@/pages/public/public-page"
import { SignInBox } from "@/pages/public/sign-in-box"
import { textsNow, useTexts } from "@/texts"

/** How often somebody who waits and looks at the page hears whether the club has answered. */
const LOOK_AGAIN_MS = 60_000

/** What became of the reader's own request, as far as the club has said. */
const requestOf = (info: JoinPreviewDto) => {
  const request = info.ask?.request
  return request ? (request.askAgainAt ? "declined" : "waits") : null
}

/** Either link of a club, in all its states. Signing in happens here, so nobody loses the link on the way. */
export default function JoinPage() {
  const texts = useTexts()
  const t = texts.invitations
  const { code = "" } = useParams()
  const stayOn = `/join/${encodeURIComponent(code)}`
  const [request, setRequest] = useState<ReturnType<typeof requestOf>>(null)
  const preview = useGetJoinPreviewQuery(code, {
    skip: code === "",
    pollingInterval: request === "waits" ? LOOK_AGAIN_MS : 0,
    skipPollingIfUnfocused: true,
    // Also after a no: an admin may take it back, and one day they can ask again.
    refetchOnFocus: request !== null,
  })
  const me = useGetMeQuery()
  const ended = useAppSelector((state) => state.appState.session === "ended")
  useSamePerson(me.data && me.data.user.id, stayOn)
  const title = useRef<HTMLHeadingElement>(null)

  const info = preview.data
  // Signing in or out asks for everything again. The club stays on the page meanwhile.
  const [last, setLast] = useState(info)
  if (info && info !== last) setLast(info)
  if (info && requestOf(info) !== request) setRequest(requestOf(info))

  const signedOut =
    ended ||
    me.data === null ||
    (isApiError(me.error) && me.error.status === 401)
  const person = signedOut ? null : me.data
  const loading = preview.isLoading || me.isLoading
  const slow = useDelayedPending(loading)
  useFocusOnChange(
    info && !loading ? stateOf(info, person?.user.id ?? null) : null,
    title
  )

  // Only our server knows which links there are.
  const gone =
    isApiError(preview.error) &&
    preview.error.status === 404 &&
    preview.error.problem !== null
  if (gone) return <DeadLink title={t.dead.title} next={t.dead.why(null)} />
  if ((preview.isError && !info) || (me.isError && !signedOut && !me.data))
    return (
      <PublicPage
        tab={t.tab}
        title={texts.shared.state.unavailable}
        lead={notTheirConnection(preview.error ?? me.error) ?? t.notLoaded}
      >
        <PendingButton
          variant="outline"
          className="justify-self-start"
          pending={preview.isFetching || me.isFetching}
          pendingLabel={texts.common.loading}
          onClick={() => {
            if (preview.isError) void preview.refetch()
            if (me.isError) void me.refetch()
          }}
        >
          {texts.common.retry}
        </PendingButton>
      </PublicPage>
    )

  if (!info || person === undefined) {
    if (last)
      return (
        <PublicPage
          tab={last.ask ? t.ask.tab : t.tab}
          intro={last.ask ? t.ask.intro : t.invitedBy(last.invitedByName)}
          title={last.workspaceName}
          titleRef={title}
        >
          {slow && <Waiting />}
        </PublicPage>
      )
    return slow ? (
      <div className="grid w-full max-w-sm gap-4">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-10 w-72" />
        <Waiting />
      </div>
    ) : null
  }

  if (info.expired)
    return (
      <DeadLink title={t.dead.expired} next={t.dead.why(info.invitedByName)} />
    )
  if (info.alreadyMember)
    return <AlreadyIn info={info} me={me} titleRef={title} />
  if (info.ask)
    return (
      <AskPage
        // What somebody else typed is not for the next person.
        key={person?.user.id}
        code={code}
        info={info}
        ask={info.ask}
        me={person}
        ended={ended}
        stayOn={stayOn}
        draftKey={askDraft(info.workspaceId)}
        titleRef={title}
      />
    )
  return (
    <InvitePage
      code={code}
      info={info}
      me={person}
      stayOn={stayOn}
      titleRef={title}
    />
  )
}

const Waiting = () => (
  <>
    <Skeleton className="h-12 w-full rounded-full" />
    <StartingNote />
  </>
)

/** Somebody who may join at once: they have the link for the closed chat, or a club admin added their address. */
function InvitePage({
  code,
  info,
  me,
  stayOn,
  titleRef,
}: {
  code: string
  info: JoinPreviewDto
  me: MeDto | null
  stayOn: string
  titleRef: Ref<HTMLHeadingElement>
}) {
  const t = useTexts().invitations
  const inviter = info.invitedByName
  const page = (children: ReactNode) => (
    <PublicPage
      tab={t.tab}
      intro={t.invitedBy(inviter)}
      title={info.workspaceName}
      titleRef={titleRef}
    >
      {children}
    </PublicPage>
  )

  if (me)
    return page(
      <>
        <Join code={code} inviter={inviter} />
        <AccountLine email={me.user.email} stayOn={stayOn} />
        <NextSteps steps={[t.link.stepParts, t.link.stepShow]} />
      </>
    )
  const signIn = <SignInBox address={chatLinks.join(code)} to="join" />
  if (inAppHere()) return page(signIn)
  return page(
    <>
      {signIn}
      <NextSteps
        steps={[t.link.stepSignIn, t.link.stepParts, t.link.stepShow]}
      />
    </>
  )
}

function Join({ code, inviter }: { code: string; inviter: string | null }) {
  const t = useTexts().invitations
  const navigate = useNavigate()
  const [joinWorkspace, { isLoading }] = useJoinWorkspaceMutation()
  const [failure, setFailure] = useState<unknown>(null)
  const ownClub = useOwnEmptyClub()
  const [deletesOwn, setDeletesOwn] = useState(false)
  const [deleteClub] = useDeleteClubMutation()

  const onJoin = async () => {
    setFailure(null)
    try {
      await joinWorkspace(code).unwrap()
      navigate("/app", { replace: true })
      if (ownClub && deletesOwn)
        await deleteClub(ownClub.workspaceId)
          .unwrap()
          .catch(() =>
            notify.error(
              textsNow().invitations.link.ownNotDeleted({
                club: ownClub.workspaceName,
              })
            )
          )
    } catch (error) {
      setFailure(error)
    }
  }

  return (
    <div className="grid gap-2">
      {failure !== null && (
        <p role="alert" className="mb-2 text-destructive-text">
          {isApiError(failure) && failure.problem?.code === "invite/expired"
            ? t.dead.expiredMeanwhile(inviter)
            : problemMessage(failure, t.joinFailed)}
        </p>
      )}
      <PendingButton
        size="lg"
        pending={isLoading}
        pendingLabel={t.joining}
        onClick={() => void onJoin()}
      >
        {t.link.join}
      </PendingButton>
      {ownClub && (
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-pretty">
          <Checkbox
            checked={deletesOwn}
            onCheckedChange={setDeletesOwn}
            className="mt-0.5 size-5"
          />
          <span className="min-w-0 wrap-anywhere">
            {t.link.deleteOwn({ club: ownClub.workspaceName })}
          </span>
        </label>
      )}
    </div>
  )
}

function NextSteps({ steps }: { steps: string[] }) {
  const t = useTexts().invitations
  return (
    <section>
      <h2 className="font-semibold">{t.link.next}</h2>
      <ol className="mt-3 grid gap-3">
        {steps.map((step, i) => (
          <li key={step} className="flex gap-3">
            <span
              aria-hidden="true"
              className="w-6 shrink-0 font-poster text-section"
            >
              {i + 1}
            </span>
            <span className="text-pretty">{step}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Also kept while a request waits, so that whoever withdraws it to correct something finds it filled in. */
const askDraft = (workspaceId: string) => `ask.${workspaceId}`

function AlreadyIn({
  info: { workspaceId, workspaceName },
  me,
  titleRef,
}: {
  info: JoinPreviewDto
  me: ReturnType<typeof useGetMeQuery>
  titleRef: Ref<HTMLHeadingElement>
}) {
  const { invitations: t, common } = useTexts()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { refetch, isFetching } = me
  const has = (data: MeDto | null | undefined) =>
    data?.memberships.some((m) => m.workspaceId === workspaceId) ?? false
  // The club has just let them in. Until the session knows, the guard would send them to "no club".
  const known = has(me.data)
  useEffect(() => {
    if (!known) void refetch()
  }, [known, refetch])
  useEffect(() => discardDraft(askDraft(workspaceId)), [workspaceId])

  const open = async () => {
    if (!known) {
      const { data, error } = await refetch()
      if (!has(data)) return notify.failed(error, t.notLoaded)
    }
    // They may have looked at another club of theirs last.
    dispatch(workspaceSelected(workspaceId))
    navigate("/app", { replace: true })
  }

  return (
    <PublicPage
      tab={t.tab}
      intro={t.alreadyIn}
      title={workspaceName}
      titleRef={titleRef}
    >
      <PendingButton
        size="lg"
        pending={!known && isFetching}
        pendingLabel={common.loading}
        onClick={() => void open()}
      >
        {t.link.open}
      </PendingButton>
    </PublicPage>
  )
}

function DeadLink({ title, next }: { title: string; next: string }) {
  const t = useTexts().invitations
  return (
    <PublicPage tab={t.tab} title={title} lead={next}>
      <Button
        variant="outline"
        className="justify-self-start"
        nativeButton={false}
        render={<Link to="/login" />}
      >
        {t.dead.goOn}
      </Button>
    </PublicPage>
  )
}

/** What the page shows, in one word for each state. */
const stateOf = (info: JoinPreviewDto, userId: string | null) =>
  [
    userId,
    info.alreadyMember,
    info.ask?.open,
    info.ask?.request?.id,
    info.ask?.request?.askAgainAt,
  ].join()

/** When the page changes in place and the pressed button goes with the old state, the keyboard goes on from the title. */
function useFocusOnChange(
  /** null while it is not known. */
  state: string | null,
  title: { current: HTMLElement | null }
) {
  const before = useRef<string>(null)
  useEffect(() => {
    if (state === null) return
    const changed = before.current !== null && before.current !== state
    before.current = state
    if (changed && document.activeElement === document.body)
      title.current?.focus({ preventScroll: true })
  }, [state, title])
}
