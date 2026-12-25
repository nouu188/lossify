import { useEffect } from "react"
import { Link, isRouteErrorResponse, useRouteError } from "react-router-dom"

import { PageState } from "@/components/states/page-state"
import { Button } from "@/components/ui/button"
import NotFoundPage from "@/pages/public/not-found-page"
import { useTexts } from "@/texts"

/** The page's code did not arrive: no connection, or a new version replaced the file. */
function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(
    message
  )
}

const reload = () => window.location.reload()

/** Replaces the whole screen, shell included, so it centres itself. */
export default function RouteErrorPage() {
  const t = useTexts().signIn.broken
  const error = useRouteError()
  return (
    <main className="grid min-h-svh place-items-center">
      {isRouteErrorResponse(error) && error.status === 404 ? (
        <NotFoundPage />
      ) : !isChunkLoadError(error) ? (
        <BrokenPage title={t.fault} description={t.faultWhy} />
      ) : navigator.onLine ? (
        <BrokenPage title={t.notLoaded} description={t.notLoadedWhy} />
      ) : (
        <OfflinePage />
      )}
    </main>
  )
}

/** A page that was never opened on this device before, asked for without signal. */
function OfflinePage() {
  const t = useTexts().signIn.broken
  useEffect(() => {
    window.addEventListener("online", reload)
    return () => window.removeEventListener("online", reload)
  }, [])
  return (
    <BrokenPage
      title={t.offline}
      description={t.offlineWhy}
      retry={t.tryAgain}
    />
  )
}

function BrokenPage({
  title,
  description,
  retry,
}: {
  title: string
  description: string
  retry?: string
}) {
  const t = useTexts()
  return (
    <>
      <title>{`${title} · Lossify`}</title>
      <PageState
        kind="unavailable"
        title={title}
        description={description}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={reload}>{retry ?? t.signIn.broken.reload}</Button>
            <Button
              variant="ghost"
              nativeButton={false}
              render={<Link to="/app" />}
            >
              {t.common.goHome}
            </Button>
          </div>
        }
      />
    </>
  )
}
