import type { ReactNode } from "react"
import { NavLink } from "react-router-dom"

import { AiMark } from "@/features/ai/ai-mark"
import { AskButton } from "@/features/ai/ask-button"
import { useAskLabel } from "@/features/ai/use-ask-label"
import { useNavItems } from "@/layouts/nav-items"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** 12 px, and with large text no wider than five fit next to each other. */
const PLACE =
  "group flex size-full flex-col items-center justify-center gap-0.5 text-[min(0.75rem,3.6vw)] font-semibold whitespace-nowrap -outline-offset-2"

/** Phone navigation (below md): the pages, and at the right end the assistant. 56 px tall plus the safe area. */
export function BottomNav({
  asking,
  onAsk,
}: {
  /** The assistant is open. */
  asking: boolean
  onAsk: () => void
}) {
  const t = useTexts()
  const items = useNavItems()
  const askLabel = useAskLabel()
  return (
    <nav
      aria-label={t.frame.pages}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {/* Each as wide as its word needs: "Chương trình" is twice as long as "Cá nhân". */}
      <ul className="flex h-14 *:min-w-0 *:flex-auto">
        {items.map(({ to, end, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  PLACE,
                  isActive ? "text-foreground" : "text-muted-foreground"
                )
              }
            >
              <Pill>
                <Icon className="size-5" aria-hidden="true" />
              </Pill>
              {label}
            </NavLink>
          </li>
        ))}
        <li>
          <AskButton
            open={asking}
            onClick={onAsk}
            className={cn(PLACE, "text-muted-foreground")}
          >
            <Pill>
              <AiMark className="size-5" />
            </Pill>
            {askLabel}
          </AskButton>
        </li>
      </ul>
    </nav>
  )
}

/** Filled on the page that is open. With large text it gets narrower, so that the words have the room. */
function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full px-[clamp(0.25rem,(100vw-15rem)/9,1rem)] py-0.5 transition-colors duration-(--duration-base) group-aria-[current=page]:bg-foreground group-aria-[current=page]:text-background">
      {children}
    </span>
  )
}
