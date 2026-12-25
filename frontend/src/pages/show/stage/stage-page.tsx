import type { ReactNode } from "react"
import { Link } from "react-router-dom"

import { useRealtime } from "@/app/realtime/use-realtime"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { EmptyState } from "@/components/states/empty-state"
import { PageState } from "@/components/states/page-state"
import { StartingNote } from "@/components/states/starting-note"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { Stage } from "@/pages/show/stage/stage"
import { StageFrame } from "@/pages/show/stage/stage-frame"
import { useStageLineup } from "@/pages/show/stage/use-stage-lineup"
import { useTexts } from "@/texts"

/** Full screen, outside the app: what a performer reads from a music stand in the dark. */
export default function StagePage() {
  const { spaceId } = useSpaceRoute()
  return <StageLoader key={spaceId} spaceId={spaceId} />
}

function StageLoader({ spaceId }: { spaceId: string }) {
  const { common, stage: t } = useTexts("show")
  const { workspaceId, memberId } = useSession()
  const { lineup, gone, failed, savedAt, retry } = useStageLineup(spaceId)
  const showSkeleton = useDelayedPending(!lineup && !gone && !failed)
  // The app shell is not mounted here, so changes to the running order arrive through the page's own stream.
  useRealtime(workspaceId ?? undefined, memberId ?? undefined)

  if (lineup && lineup.order.length > 0)
    return <Stage spaceId={spaceId} lineup={lineup} savedAt={savedAt} />

  const exit = (
    <Button
      variant="outline"
      nativeButton={false}
      render={<Link to={`/app/shows/${spaceId}`} />}
    >
      {t.backToShow}
    </Button>
  )
  if (lineup) {
    return (
      <StageMessage>
        <EmptyState
          kind="waiting"
          title={t.empty.title}
          description={t.empty.why}
          action={exit}
        />
      </StageMessage>
    )
  }
  if (gone) {
    return (
      <StageMessage>
        <PageState kind="gone" />
      </StageMessage>
    )
  }
  if (failed) {
    return (
      <StageMessage>
        <PageState
          kind="unavailable"
          description={t.notSavedHere}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={retry}>{common.retry}</Button>
              {exit}
            </div>
          }
        />
      </StageMessage>
    )
  }
  return (
    <StageMessage>
      {showSkeleton && (
        <div className="grid gap-6 p-6" aria-busy="true">
          <Skeleton className="h-28 w-72" />
          <Skeleton className="h-24 w-28" />
        </div>
      )}
      <StartingNote className="max-w-sm p-6" />
    </StageMessage>
  )
}

function StageMessage({ children }: { children: ReactNode }) {
  const { common } = useTexts()
  return (
    <StageFrame>
      <title>{`${common.pages.stage} · Lossify`}</title>
      <main className="m-auto max-h-full overflow-y-auto">{children}</main>
    </StageFrame>
  )
}
