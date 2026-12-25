import { Search } from "lucide-react"
import { Link } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { LossifyLogo } from "@/components/shared/lossify-logo"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { Button } from "@/components/ui/button"
import { AccountMenu } from "@/layouts/account-menu"
import { useTexts } from "@/texts"

/** Phones only. It scrolls away: the bottom navigation is what stays. */
export function AppHeader({ onSearch }: { onSearch: () => void }) {
  const { me } = useSession()
  const { frame: t } = useTexts()
  return (
    <header
      data-print="hide"
      className="flex h-14 items-center gap-1 pr-2 pl-4 md:hidden"
    >
      <div className="@container min-w-0 flex-1">
        <Link
          to="/app"
          aria-label={t.logo}
          className="flex min-h-[44px] w-fit min-w-[44px] items-center rounded-md"
        >
          <LossifyLogo withWordmark className="size-7" />
        </Link>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.search.open}
        onClick={onSearch}
      >
        <Search />
      </Button>
      <AccountMenu
        side="bottom"
        trigger={
          <Button
            variant="ghost"
            size="icon"
            // Starts with what it shows, as in the bar at the side.
            aria-label={t.accountOf({ name: me?.user.name ?? "" })}
          >
            <MemberAvatar
              name={me?.user.name ?? "?"}
              avatarUrl={me?.user.avatarUrl}
            />
          </Button>
        }
      />
    </header>
  )
}
