import { useUpdateMemberMutation } from "@/app/api/endpoints/workspace"
import { useSession } from "@/app/session/use-session"

/** Saves what the caller sings or plays. From then on it is their own word, even if somebody else had filled in the same. */
export function useSaveMyParts() {
  const { workspaceId: wid, memberId } = useSession()
  const [updateMember] = useUpdateMemberMutation()
  return async (capabilities: string[]) => {
    if (!wid || !memberId) return
    await updateMember({ wid, memberId, body: { capabilities } }).unwrap()
  }
}
