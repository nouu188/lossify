import type { ReactElement } from "react"
import { CircleUser, LogOut, Monitor, Moon, Sun } from "lucide-react"
import { Link, useNavigate } from "react-router-dom"

import { useGetMeQuery } from "@/app/api/endpoints/auth"
import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import { useSignOut } from "@/app/session/use-sign-out"
import { useTheme } from "@/components/theme-provider"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LANGUAGE_NAMES, LANGUAGES, type Language } from "@/contracts/language"
import { workspaceSelected } from "@/features/app-state/app-state-slice"
import { useChooseLanguage } from "@/features/language/use-choose-language"
import { useLanguage, useTexts } from "@/texts"

const THEMES = [
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
  { value: "system", icon: Monitor },
] as const

/** The page Me, clubs for somebody who is in several, theme and log out, opened from the caller's own name or photo. */
export function AccountMenu({
  trigger,
  side = "top",
}: {
  trigger: ReactElement
  side?: "top" | "bottom"
}) {
  const { theme, setTheme } = useTheme()
  const t = useTexts()
  const language = useLanguage()
  const chooseLanguage = useChooseLanguage()
  const { signOut, isSigningOut } = useSignOut()
  const clubs = useGetMeQuery().data?.memberships ?? []
  const { workspaceId } = useSession()
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const openClub = (id: string) => {
    dispatch(workspaceSelected(id))
    // The page that is open belongs to the club they leave.
    navigate("/app")
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent side={side} align="end" className="w-56">
        <DropdownMenuItem render={<Link to="/app/me" />}>
          <CircleUser /> {t.common.pages.me}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {clubs.length > 1 && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t.common.pages.club}</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={workspaceId}
                onValueChange={(id) => openClub(id as string)}
              >
                {clubs.map((club) => (
                  <DropdownMenuRadioItem
                    key={club.workspaceId}
                    value={club.workspaceId}
                    closeOnClick
                  >
                    <span className="min-w-0 wrap-anywhere">
                      {club.workspaceName}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t.language.label}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={language}
            onValueChange={(value) => void chooseLanguage(value as Language)}
          >
            {LANGUAGES.map((value) => (
              <DropdownMenuRadioItem key={value} value={value} lang={value}>
                {LANGUAGE_NAMES[value]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t.frame.look}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(value) => setTheme(value as typeof theme)}
          >
            {THEMES.map(({ value, icon: Icon }) => (
              <DropdownMenuRadioItem key={value} value={value}>
                <Icon /> {t.shared.theme[value]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={isSigningOut}
          onClick={() => void signOut()}
        >
          <LogOut /> {t.common.logOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
