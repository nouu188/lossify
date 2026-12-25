import { type ReactNode, useEffect, useRef } from "react"
import { Link, useLocation } from "react-router-dom"

import { useGetAiStatusQuery } from "@/app/api/endpoints/ai"
import { useGetMeQuery } from "@/app/api/endpoints/auth"
import {
  useGetCalendarLinkQuery,
  useListMembersQuery,
} from "@/app/api/endpoints/workspace"
import { useSession } from "@/app/session/use-session"
import { InkScope } from "@/components/shared/ink-scope"
import { LanguageSwitch } from "@/components/shared/language-switch"
import { Page, PageHeader } from "@/components/shared/page-header"
import { ThemePicker } from "@/components/shared/theme-toggle"
import { Skeleton } from "@/components/ui/skeleton"
import { coverFor } from "@/contracts/logic"
import { AiSettings } from "@/features/ai/ai-settings"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useShortWait } from "@/hooks/use-short-wait"
import { useViewParams } from "@/hooks/use-view-params"
import { cn } from "@/lib/utils"
import { FreeTimePanel } from "@/pages/availability/free-time-panel"
import { useFreeTimeLoading } from "@/pages/availability/use-slots"
import { Account } from "@/pages/me/account"
import { CalendarLink } from "@/pages/me/calendar-link"
import { MyInvitations } from "@/pages/me/my-invitations"
import { MyParts } from "@/pages/me/my-parts"
import { MyRequests } from "@/pages/me/my-requests"
import { useTexts, type Texts } from "@/texts"

const sectionsOf = (t: Texts) => [
  { id: "free-time", label: t.common.pages.freeTime },
  { id: "parts", label: t.me.parts },
  { id: "calendar", label: t.me.calendar.title },
  { id: "language", label: t.language.label },
  { id: "look", label: t.me.look },
  // Only while the assistant has something to show here.
  {
    id: "assistant",
    label: "Lossify AI",
    className: "group-has-[#assistant:empty]/me:hidden",
  },
  { id: "account", label: t.me.account.title },
]

/** Everything about the caller. Printed in their own ink, the one their avatar has everywhere. */
export default function MePage() {
  const { me, membership, workspaceId } = useSession()
  const { invitations = [], joinRequests = [] } = useGetMeQuery().data ?? {}
  // Each of these brings a section, a button or marks that would move what stands below: the page comes with them.
  const wid = workspaceId ?? ""
  const skip = !workspaceId
  const parts = [
    useGetAiStatusQuery(wid, { skip }).isLoading,
    useGetCalendarLinkQuery(wid, { skip }).isLoading,
    // How they can leave the club depends on who else is in it.
    useListMembersQuery(wid, { skip: membership?.role !== "admin" }).isLoading,
    useFreeTimeLoading(),
  ]
  const { waits } = useShortWait(parts.includes(true))
  const showsPlace = useDelayedPending(waits)
  const isReady = Boolean(me) && !waits && !showsPlace
  const { hash, key } = useLocation()
  const { view, setView } = useViewParams()
  const t = useTexts()
  const title = useRef<HTMLHeadingElement>(null)
  useFocusAfterRemoval(invitations.length + joinRequests.length, title)

  // The router scrolls to the section when the page is there at once. Keyboard and screen reader users should arrive too.
  const isLate = useRef(false)
  useEffect(() => {
    if (!isReady) {
      isLate.current = true
      return
    }
    const section = hash ? document.getElementById(hash.slice(1)) : null
    if (isLate.current) section?.scrollIntoView()
    isLate.current = false
    section?.focus({ preventScroll: true })
  }, [hash, key, isReady])

  if (showsPlace)
    return (
      <Page>
        <Skeleton className="h-96" />
      </Page>
    )
  if (!me || !isReady) return null
  return (
    <Page className="group/me">
      <PageHeader title={t.common.pages.me} titleRef={title}>
        {membership
          ? t.me.roleIn({
              name: me.user.name,
              club: membership.workspaceName,
              isAdmin: membership.role === "admin",
            })
          : me.user.name}
      </PageHeader>
      <InkScope
        ink={coverFor(me.user.name).ink}
        className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-16 md:mt-10 lg:grid-cols-[minmax(0,44rem)_minmax(0,11rem)]"
      >
        <nav
          aria-label={t.me.onThisPage}
          className="hidden lg:order-last lg:block"
        >
          <ul className="sticky top-10 grid">
            {sectionsOf(t).map(({ id, label, className }) => (
              <li key={id} className={className}>
                <Link
                  to={`#${id}`}
                  replace
                  className="flex min-h-9 items-center rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors duration-(--duration-fast) hover:bg-muted hover:text-foreground"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-14">
          <MyInvitations invitations={invitations} />
          <MyRequests requests={joinRequests} />
          <Section
            id="free-time"
            title={t.common.pages.freeTime}
            intro={t.me.freeTimeWhy}
          >
            <FreeTimePanel
              week={view.week}
              onWeek={(week) => setView({ week })}
            />
          </Section>
          <Section id="parts" title={t.me.parts} intro={t.me.partsWhy}>
            <MyParts />
          </Section>
          {workspaceId && (
            <Section
              id="calendar"
              title={t.me.calendar.title}
              intro={t.me.calendar.why}
            >
              <CalendarLink workspaceId={workspaceId} />
            </Section>
          )}
          <Section id="language" title={t.language.label}>
            <LanguageSwitch />
          </Section>
          <Section id="look" title={t.me.look}>
            <ThemePicker />
          </Section>
          <div
            id="assistant"
            tabIndex={-1}
            className="outline-none empty:hidden"
          >
            <AiSettings />
          </div>
          <Section id="account" title={t.me.account.title}>
            <Account user={me.user} />
          </Section>
        </div>
      </InkScope>
    </Page>
  )
}

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string
  title: string
  intro?: string
  children: ReactNode
}) {
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      className="outline-none"
    >
      <h2 id={`${id}-title`} className="font-poster text-section">
        {title}
      </h2>
      {intro && <p className="mt-1 text-pretty">{intro}</p>}
      <div className={cn(intro ? "mt-4" : "mt-3")}>{children}</div>
    </section>
  )
}
