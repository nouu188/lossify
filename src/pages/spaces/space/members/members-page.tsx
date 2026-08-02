import { Plus } from "lucide-react"
import { useState } from "react"

import { useAppSelector } from "@/app/hooks"
import { Button } from "@/components/ui/button"
import { SpacePageHeader } from "@/pages/spaces/space/components/space-page-header"
import { useSpaceId } from "@/pages/spaces/space/hooks/use-space-id"
import {
  MemberRoleEditor,
  MembersList,
} from "@/pages/spaces/space/members/components/space-members-panel"
import { selectAllMembers } from "@/features/space-planning/selectors"

export function MembersPage() {
  const spaceId = useSpaceId()
  const isAdmin = useAppSelector((state) => state.session.role === "admin")
  const allMembers = useAppSelector(selectAllMembers)
  const [editorMemberId, setEditorMemberId] = useState<string | null>(null)
  const editingMember = editorMemberId
    ? allMembers.find((member) => member.id === editorMemberId)
    : undefined

  return (
    <section className="min-w-0 space-y-4">
      <SpacePageHeader
        title="Members"
        description="The people participating in this space and the roles they can cover."
        actions={
          isAdmin ? (
            <Button
              type="button"
              size="sm"
              onClick={() => setEditorMemberId("new")}
            >
              <Plus data-icon="inline-start" />
              Add member
            </Button>
          ) : undefined
        }
      />
      <MembersList
        spaceId={spaceId}
        isAdmin={isAdmin}
        onAddMember={() => setEditorMemberId("new")}
        onEditMember={setEditorMemberId}
      />
      {isAdmin && editorMemberId && (
        <MemberRoleEditor
          key={editorMemberId}
          spaceId={spaceId}
          member={editingMember}
          open
          onOpenChange={(open) => !open && setEditorMemberId(null)}
        />
      )}
    </section>
  )
}
