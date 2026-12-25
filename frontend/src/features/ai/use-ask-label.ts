import { useGetAiStatusQuery } from "@/app/api/endpoints/ai"
import { useSession } from "@/app/session/use-session"
import { useTexts } from "@/texts"

/** On the button that opens the assistant's window. Where a club has no AI, it promises none. */
export function useAskLabel(): string {
  const t = useTexts()
  const { workspaceId } = useSession()
  const { data: status } = useGetAiStatusQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  return t.frame.ask(status && status.configured && status.enabled)
}
