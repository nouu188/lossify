import { Outlet, ScrollRestoration } from "react-router-dom"

import { LanguageSwitch } from "@/components/shared/language-switch"
import { LossifyLogo } from "@/components/shared/lossify-logo"
import { ThemeToggle } from "@/components/shared/theme-toggle"
import { PageAnnouncer } from "@/layouts/page-announcer"
import { CoverWall } from "@/pages/public/cover-wall"

const GUTTER = "px-4 md:px-8 lg:px-12 xl:px-16"

/**
 * Signed-out pages: a wall of covers, above the page on phones and beside it on wide screens. Every title stands at the
 * same height there: in the middle it would jump with each line that comes or goes below it.
 */
export function PublicLayout() {
  return (
    <div className="flex min-h-svh flex-col lg:grid lg:grid-cols-[minmax(27rem,2fr)_3fr] lg:grid-rows-[auto_1fr]">
      <header
        className={`flex min-h-16 flex-wrap items-center justify-between gap-x-2 py-2 lg:min-h-24 ${GUTTER}`}
      >
        <LossifyLogo withWordmark />
        <div className="-mr-2 flex items-center gap-1">
          <LanguageSwitch quiet />
          <ThemeToggle />
        </div>
      </header>
      <CoverWall className="h-[clamp(7.5rem,60svh-16rem,14.5rem)] lg:sticky lg:top-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-svh" />
      <main
        id="main"
        tabIndex={-1}
        className={`flex flex-1 flex-col pt-8 pb-12 outline-none lg:pt-[14svh] lg:pb-24 ${GUTTER}`}
      >
        <Outlet />
      </main>
      <PageAnnouncer />
      <ScrollRestoration />
    </div>
  )
}

export default PublicLayout
