import type { ReactNode, Ref } from "react"

import { cn } from "@/lib/utils"

/** Page title with its actions. Also names the browser tab. */
export function PageHeader({
  title,
  titleRef,
  children,
  actions,
  className,
}: {
  title: string
  /** Where the keyboard goes on when something on the page took the focus with it. */
  titleRef?: Ref<HTMLHeadingElement>
  /** One supporting line. Leave out when the page explains itself. */
  children?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-end justify-between gap-x-6 gap-y-4",
        className
      )}
    >
      <title>{`${title} · Lossify`}</title>
      <div className="min-w-0">
        <h1
          ref={titleRef}
          tabIndex={titleRef ? -1 : undefined}
          className="font-poster text-title wrap-anywhere outline-none"
        >
          {title}
        </h1>
        {children && (
          <p className="mt-1 max-w-prose text-pretty wrap-anywhere text-muted-foreground">
            {children}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  )
}

/** Width and padding shared by every page inside the app shell. */
export function Page({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-6xl px-4 pt-6 pb-dock md:px-8 md:pt-10",
        className
      )}
    >
      {children}
    </div>
  )
}
