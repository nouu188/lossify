import { useEffect } from "react"

import { useGetAiStatusQuery } from "@/app/api/endpoints/ai"
import { useSession } from "@/app/session/use-session"
import { useTexts } from "@/texts"

/** The club, and whether it has AI, as it was the last time. Else the button would change its name at every start. */
const KEY = "Lossify.ai"

function lastTime(workspaceId: string | null): boolean | undefined {
  try {
    const [id, has] = window.localStorage.getItem(KEY)?.split(" ") ?? []
    return id === workspaceId ? has === "ai" : undefined
  } catch {
    return undefined
  }
}

/** On the button that opens the assistant's window. Where a club has no AI, it promises none. */
export function useAskLabel(): string {
  const t = useTexts()
  const { workspaceId } = useSession()
  const { data: status } = useGetAiStatusQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  const hasAi = status && status.configured && status.enabled
  useEffect(() => {
    if (hasAi === undefined) return
    try {
      window.localStorage.setItem(KEY, `${workspaceId} ${hasAi ? "ai" : "no"}`)
    } catch {
      // Storage blocked: the button says its short name until the answer is here.
    }
  }, [workspaceId, hasAi])
  return t.frame.ask(hasAi ?? lastTime(workspaceId))
}
