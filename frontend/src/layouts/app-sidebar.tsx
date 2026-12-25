import { ChevronsUpDown, PanelLeft, Search } from "lucide-react"
import type { ReactNode } from "react"
import { NavLink } from "react-router-dom"

import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import { CoverThumb } from "@/components/shared/cover-thumb"
import { LossifyLogo } from "@/components/shared/lossify-logo"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { AiMark } from "@/features/ai/ai-mark"
import { AskButton } from "@/features/ai/ask-button"
import { useAskLabel } from "@/features/ai/use-ask-label"
import { usePictureDock } from "@/features/pictures/dock-context"
import { sidebarOpenChanged } from "@/features/ui-preferences/ui-preferences-slice"
import { useFormat } from "@/hooks/use-format"
import { useMediaQuery } from "@/hooks/use-media-query"
import { AccountMenu } from "@/layouts/account-menu"
import { useNavItems } from "@/layouts/nav-items"
import { cn } from "@/lib/utils"
import { sortShows } from "@/pages/shows/sort-shows"
import { useNow } from "@/hooks/use-now"
import { useTexts } from "@/texts"

const MAX_SHOWS = 6
const ROW =
  "flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors duration-(--duration-fast)"

/** One sidebar destination. Collapsed: the icon alone, named by a tooltip. */
function Row({
  to,
  end,
  label,
  icon,
  detail,
  open,
}: {
  to: string
  end?: boolean
  label: string
  icon: ReactNode
  detail?: string
  open: boolean
}) {
  const link = (
    <NavLink
      to={to}
      end={end}
      aria-label={open ? undefined : label}
      className={({ isActive }) =>
        cn(
          ROW,
          !open && "justify-center px-0",
          isActive
            ? "bg-foreground/8 text-foreground"
            : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        )
      }
    >
      {icon}
      {open && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {open && detail && (
        <span className="text-xs font-normal text-muted-foreground">
          {detail}
        </span>
      )}
    </NavLink>
  )
  if (open) return link
  return (
    <Tooltip>
      <TooltipTrigger render={link} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

/** Desktop navigation (md and up): the club, search, the assistant, pages, and the shows coming up. */
export function AppSidebar({
  onSearch,
  asking,
  onAsk,
}: {
  onSearch: () => void
  /** The assistant is open. */
  asking: boolean
  onAsk: () => void
}) {
  const { frame: t } = useTexts()
  const dispatch = useAppDispatch()
  const isOpen = useAppSelector((state) => state.uiPreferences.isSidebarOpen)
  const { isDrawn, isColumn } = usePictureDock()
  const isNarrow = useMediaQuery("(width < 80rem)")
  /** The page, a picture beside it and the names of the pages: too much for a small laptop. */
  const makesRoom = isDrawn && isColumn && isNarrow
  const open = isOpen && !makesRoom
  const { membership, me, workspaceId, timezone } = useSession()
  const items = useNavItems()
  const askLabel = useAskLabel()
  const format = useFormat()
  const now = useNow()
  const { data: spaces = [] } = useListSpacesQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  const shows = sortShows(spaces, now, timezone).upcoming.slice(0, MAX_SHOWS)

  const ask = (
    <AskButton
      open={asking}
      onClick={onAsk}
      aria-label={open ? undefined : askLabel}
      className={cn(
        ROW,
        "mt-1 text-muted-foreground hover:bg-foreground/5 hover:text-foreground aria-expanded:bg-foreground/8 aria-expanded:text-foreground",
        !open && "justify-center px-0"
      )}
    >
      <AiMark className="size-[1.125rem]" />
      {open && askLabel}
    </AskButton>
  )
  const toggle = (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={open ? t.collapseSidebar : t.expandSidebar}
      aria-expanded={open}
      className="text-muted-foreground"
      onClick={() => dispatch(sidebarOpenChanged(!open))}
    >
      <PanelLeft />
    </Button>
  )

  return (
    <aside
      aria-label={t.sidebar}
      data-print="hide"
      className={cn(
        "sticky top-0 hidden h-svh shrink-0 flex-col border-r bg-sidebar md:flex",
        open ? "w-64" : "w-16"
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2.5 px-3 pt-4 pb-3",
          !open && "flex-col"
        )}
      >
        <LossifyLogo />
        {open && (
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-poster text-xl leading-none">Lossify</p>
            <p className="truncate text-xs text-muted-foreground">
              {membership?.workspaceName}
            </p>
          </div>
        )}
        {!makesRoom && toggle}
      </div>

      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={onSearch}
          aria-label={t.search.open}
          className={cn(
            ROW,
            "border border-input/50 bg-background font-normal text-muted-foreground hover:border-input hover:text-foreground",
            !open && "justify-center px-0"
          )}
        >
          <Search className="size-4 shrink-0" />
          {open && (
            <>
              <span className="flex-1 text-left">{t.search.open}</span>
              <kbd className="font-sans text-xs">Ctrl K</kbd>
            </>
          )}
        </button>
        {open ? (
          ask
        ) : (
          <Tooltip>
            <TooltipTrigger render={ask} />
            <TooltipContent side="right">{askLabel}</TooltipContent>
          </Tooltip>
        )}
      </div>

      <nav
        aria-label={t.pages}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-1"
      >
        <ul className="space-y-0.5">
          {items.map(({ to, end, label, icon: Icon }) => (
            <li key={to}>
              {/* On a show page the show itself is highlighted below, not "Shows" too. */}
              <Row
                to={to}
                end={end || to === "/app/shows"}
                label={label}
                icon={<Icon className="size-[1.125rem] shrink-0" />}
                open={open}
              />
            </li>
          ))}
        </ul>
        {shows.length > 0 && (
          <>
            {open ? (
              <h2 className="mt-6 mb-1 px-2.5 text-xs font-medium text-muted-foreground">
                {t.comingUp}
              </h2>
            ) : (
              <hr className="my-3" />
            )}
            <ul className="space-y-0.5">
              {shows.map((show) => (
                <li key={show.id}>
                  <Row
                    to={`/app/shows/${show.id}`}
                    label={show.name}
                    icon={<CoverThumb cover={show.cover} size="xs" />}
                    detail={format.shortDate(show.eventAt)}
                    open={open}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </nav>

      <div className="p-3">
        <AccountMenu
          trigger={
            <button
              type="button"
              // Starts with what it shows, so that it can be called by voice.
              aria-label={t.accountOf({ name: me?.user.name ?? "" })}
              className={cn(
                ROW,
                "h-12 hover:bg-foreground/5",
                !open && "justify-center px-0"
              )}
            >
              <MemberAvatar
                name={me?.user.name ?? "?"}
                avatarUrl={me?.user.avatarUrl}
              />
              {open && (
                <>
                  <span className="min-w-0 flex-1 truncate text-left">
                    {me?.user.name}
                  </span>
                  <ChevronsUpDown
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </>
              )}
            </button>
          }
        />
      </div>
    </aside>
  )
}
