import { useState } from "react"
import { useNavigate } from "react-router-dom"

import {
  useGetMemberImpactQuery,
  useRemoveSpaceMemberMutation,
} from "@/app/api/endpoints/spaces"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import { useTexts } from "@/texts"

/** Leave a show. It asks first, because nobody can undo it: without the show there is no way back to it. */
export function LeaveShowDialog({
  open,
  onOpenChange,
  spaceId,
  showName,
  memberId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  spaceId: string
  showName: string
  memberId: string
}) {
  const t = useTexts("show")
  const words = t.people.leave
  const navigate = useNavigate()
  // The server says what they come off, so it matches what will change.
  const impact = useGetMemberImpactQuery(
    { sid: spaceId, memberId },
    { skip: !open }
  )
  const [removeMember, { isLoading: leaving }] = useRemoveSpaceMemberMutation()
  const [failure, setFailure] = useState<unknown>(null)

  const whyNot = impact.isError ? words.cannotCheck : words.checkingWhy
  const text = impact.data
    ? [
        words.why({
          parts: impact.data.parts.map(({ partName, songTitle }) => ({
            part: partName,
            song: songTitle,
          })),
          rehearsals: impact.data.upcomingRehearsals.length,
        }),
        impact.data.gear.length > 0 &&
          t.gear.leavingYou({ things: impact.data.gear }),
        impact.data.pictures > 0 && words.pictures(impact.data.pictures),
      ]
        .filter(Boolean)
        .join(" ")
    : whyNot

  const leave = async () => {
    // Nobody should confirm before they could read what it changes.
    if (impact.isLoading) return
    setFailure(null)
    try {
      await removeMember({ sid: spaceId, memberId }).unwrap()
      onOpenChange(false)
      notify.success(words.left({ show: showName }))
      navigate("/app/shows", { replace: true })
    } catch (error) {
      if (!notify.refused(error, words.failed)) setFailure(error)
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={words.question}
      description={
        <>
          <span className="block wrap-anywhere">{text}</span>
          {failure !== null && (
            <span role="alert" className="mt-2 block text-destructive-text">
              {problemMessage(failure, words.failed)}
            </span>
          )}
        </>
      }
      confirmLabel={impact.isLoading ? words.checking : words.action}
      cancelLabel={t.common.stay}
      destructive
      pending={leaving}
      onConfirm={() => void leave()}
    />
  )
}
