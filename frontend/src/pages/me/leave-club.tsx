import { useState } from "react"
import { useNavigate } from "react-router-dom"

import { useGetMeQuery } from "@/app/api/endpoints/auth"
import {
  useDeleteClubMutation,
  useLeaveClubMutation,
} from "@/app/api/endpoints/club"
import { useListMembersQuery } from "@/app/api/endpoints/workspace"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import type { MembershipDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { forgetStage } from "@/lib/stage-memory"
import { wayOut } from "@/lib/way-out"
import { textsNow, useTexts } from "@/texts"

/** Leaving, or for the last person in it deleting the club, so that nobody is stuck in one. */
export function LeaveClub({ membership }: { membership: MembershipDto }) {
  const { workspaceId: wid, workspaceName: club, memberId } = membership
  const isAdmin = membership.role === "admin"
  const { me: t, common } = useTexts()
  const navigate = useNavigate()
  const me = useGetMeQuery()
  // Only an admin can be one the club cannot do without.
  const members = useListMembersQuery(wid, { skip: !isAdmin })
  const [leaveClub] = useLeaveClubMutation()
  const [deleteClub] = useDeleteClubMutation()
  const [asking, setAsking] = useState(false)
  const [pending, setPending] = useState(false)

  if (isAdmin && members.isLoading) return null
  const way = members.data ? wayOut(members.data, memberId) : "leave"
  const invited = members.data?.some((m) => m.status === "invited") ?? false

  const goOut = async (
    request: Promise<unknown>,
    what: "leave" | "deleteClub"
  ) => {
    setPending(true)
    try {
      await request
      forgetStage()
      // Without another club the guard of these pages opens "no club" as soon as the session knows.
      const { data: now } = await me.refetch()
      notify.success(textsNow().me[what].done({ club }))
      if (now?.memberships.length) navigate("/app", { replace: true })
    } catch (error) {
      setAsking(false)
      setPending(false)
      notify.failed(error, textsNow().me[what].failed)
      if (isAdmin) void members.refetch()
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        className="mt-6 -ml-4 text-left wrap-anywhere text-destructive-text"
        onClick={() => setAsking(true)}
      >
        {(way === "last-person" ? t.deleteClub : t.leave).button({
          club: me.data && me.data.memberships.length > 1 ? club : null,
        })}
      </Button>
      {way === "leave" && (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t.leave.title({ club })}
          description={t.leave.why}
          confirmLabel={t.leave.confirm}
          cancelLabel={common.stay}
          destructive
          pending={pending}
          onConfirm={() =>
            void goOut(leaveClub({ wid, memberId }).unwrap(), "leave")
          }
        />
      )}
      {way === "only-admin" && (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t.leave.onlyAdmin({ club })}
          description={t.leave.onlyAdminWhy}
          confirmLabel={t.leave.chooseAdmin}
          cancelLabel={common.stay}
          onConfirm={() => navigate("/app/club/people")}
        />
      )}
      {way === "last-person" && (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t.deleteClub.title({ club })}
          description={t.deleteClub.why({ invited })}
          confirmLabel={t.deleteClub.confirm}
          cancelLabel={t.deleteClub.keep}
          destructive
          pending={pending}
          typeToConfirm={club}
          onConfirm={() => void goOut(deleteClub(wid).unwrap(), "deleteClub")}
        />
      )}
    </>
  )
}
