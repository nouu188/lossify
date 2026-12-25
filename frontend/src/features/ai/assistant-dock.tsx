import { lazy, Suspense } from "react"
import { useMatches } from "react-router-dom"

import { useGetAiStatusQuery } from "@/app/api/endpoints/ai"
import { useSession } from "@/app/session/use-session"
import { loadPanel } from "@/features/ai/load-panel"

const AssistantPanel = lazy(async () => ({
  default: (await loadPanel()).AssistantPanel,
}))

/** The assistant's window. Its button is in the sidebar, and on phones in the bottom navigation. */
export function AssistantDock({
  panel,
  onOpenChange,
}: {
  panel: {
    open: boolean
    /** Opened at least once: it stays, so that it can close with its animation and go on answering. */
    used: boolean
  }
  onOpenChange: (open: boolean) => void
}) {
  const { workspaceId } = useSession()
  const { data: status, isLoading } = useGetAiStatusQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  const spaceId = useMatches().at(-1)?.params.spaceId
  if (!panel.used || !workspaceId || isLoading) return null

  return (
    <Suspense>
      <AssistantPanel
        open={panel.open}
        onOpenChange={onOpenChange}
        status={status}
        workspaceId={workspaceId}
        spaceId={spaceId}
      />
    </Suspense>
  )
}
