import { useState } from "react"
import { Link } from "react-router-dom"

import { useUpdateSpaceMemberMutation } from "@/app/api/endpoints/spaces"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import type { Role, SpaceMemberDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { LeaveShowDialog } from "@/pages/show/people/leave-show-dialog"
import type { PeopleContext } from "@/pages/show/people/people-context"
import { PersonParts } from "@/pages/show/people/person-parts"
import { usePersonSheets } from "@/pages/show/people/use-person-sheets"
import { useTexts } from "@/texts"

/** What a show admin can change about a person, or a person about themselves. Removing comes last, out of the way. */
export function PersonActions({
  person,
  isMe,
  context: { space, people },
}: {
  person: SpaceMemberDto
  isMe: boolean
  context: PeopleContext
}) {
  const t = useTexts("show")
  const words = t.people.role
  const [updateMember, { isLoading }] = useUpdateSpaceMemberMutation()
  const { remove } = usePersonSheets()
  const [asking, setAsking] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const { name, memberId } = person
  const isAdmin = person.role === "admin"
  const isLastAdmin =
    isAdmin && people.filter((p) => p.role === "admin").length === 1

  const setRole = async (role: Role, isUndo = false) => {
    try {
      await updateMember({
        sid: space.id,
        memberId,
        body: { role },
      }).unwrap()
      if (!isUndo)
        notify.undo(
          role === "admin" ? words.given({ name }) : words.taken({ name }),
          () => void setRole(person.role, true)
        )
    } catch (error) {
      notify.failed(error, words.failed({ name }), {
        retry: () => void setRole(role, isUndo),
      })
    }
  }

  return (
    <div className="grid gap-4 border-t pt-4">
      {!isMe && person.capabilities.length > 0 && (
        <PersonParts person={person} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-4 max-sm:flex-col max-sm:items-start">
        {isMe ? (
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link to="/app/me" />}
          >
            {t.people.parts.changeMine}
          </Button>
        ) : (
          <PendingButton
            variant="outline"
            size="sm"
            pending={isLoading}
            onClick={() =>
              isLastAdmin
                ? setAsking(true)
                : void setRole(isAdmin ? "member" : "admin")
            }
          >
            {isAdmin ? words.take : words.give}
          </PendingButton>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="-mx-3 text-destructive-text"
          onClick={() => (isMe ? setLeaving(true) : void remove(person))}
        >
          {isMe ? t.people.leave.open : t.people.remove.action}
        </Button>
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={words.question({ name })}
        description={words.questionWhy}
        confirmLabel={words.take}
        cancelLabel={words.keep}
        onConfirm={() => {
          setAsking(false)
          void setRole("member")
        }}
      />
      <LeaveShowDialog
        open={leaving}
        onOpenChange={setLeaving}
        spaceId={space.id}
        showName={space.name}
        memberId={memberId}
      />
    </div>
  )
}
