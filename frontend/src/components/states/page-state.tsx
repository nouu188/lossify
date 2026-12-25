import { useEffect, useEffectEvent, type ReactNode } from "react"
import { Link } from "react-router-dom"

import type { Cover } from "@/contracts/api"
import { CoverThumb } from "@/components/shared/cover-thumb"
import { Button } from "@/components/ui/button"
import { useTexts, type Texts } from "@/texts"

export type PageStateKind = "forbidden" | "gone" | "unavailable" | "not-found"

const COVERS: Record<PageStateKind, Cover> = {
  forbidden: { ink: "indigo", motif: "window" },
  gone: { ink: "plum", motif: "moon" },
  unavailable: { ink: "slate", motif: "rain" },
  "not-found": { ink: "turmeric", motif: "boat" },
}

function wordsFor(t: Texts, kind: PageStateKind, canRetry: boolean) {
  const { state } = t.shared
  switch (kind) {
    case "forbidden":
      return { title: state.forbidden, description: state.forbiddenWhy }
    case "gone":
      return {
        title: state.gone,
        description: state.goneWhy,
        way: { label: state.backToShows, to: "/app/shows" },
      }
    case "unavailable":
      return {
        // The device knows when it is not the fault of Lossify.
        title: navigator.onLine ? state.unavailable : t.signIn.broken.offline,
        description:
          canRetry && !navigator.onLine
            ? t.signIn.broken.offlineWhy
            : state.unavailableWhy,
      }
    case "not-found":
      return {
        title: state.notFound,
        description: state.notFoundWhy,
        way: { label: t.common.goHome, to: "/" },
      }
  }
}

/** A whole page that cannot be shown. Pass `description` to name who can help. */
export function PageState({
  kind,
  title,
  description,
  action,
  onRetry,
  className,
}: {
  kind: PageStateKind
  title?: string
  description?: string
  action?: ReactNode
  /** Asks again, with a button, and by itself once the device is online again. */
  onRetry?: () => void
  className?: string
}) {
  const t = useTexts()
  const words = wordsFor(t, kind, onRetry !== undefined)
  const retry = useEffectEvent(() => onRetry?.())
  useEffect(() => {
    const ask = () => retry()
    window.addEventListener("online", ask)
    return () => window.removeEventListener("online", ask)
  }, [])
  const heading = title ?? words.title
  return (
    <section
      className={`mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-16 text-center ${className ?? ""}`}
    >
      <title>{`${heading} · Lossify`}</title>
      <CoverThumb cover={COVERS[kind]} size="lg" className="mb-2 size-28" />
      <h1 className="font-poster text-title">{heading}</h1>
      <p className="text-pretty text-muted-foreground">
        {description ?? words.description}
      </p>
      {action === undefined && words.way ? (
        <Button
          nativeButton={false}
          variant="outline"
          render={<Link to={words.way.to} />}
        >
          {words.way.label}
        </Button>
      ) : (
        action
      )}
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          {t.common.retry}
        </Button>
      )}
    </section>
  )
}
