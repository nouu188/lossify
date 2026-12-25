import { Mail, MoreHorizontal, UserPlus } from "lucide-react"
import { useId, useState } from "react"

import {
  useRemoveMemberMutation,
  useTakeBackInvitationsMutation,
  useUpdateMemberMutation,
} from "@/app/api/endpoints/workspace"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { FieldError } from "@/components/states/field-error"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { MemberDto, Role } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import { copyValue } from "@/lib/send-message"
import { cn } from "@/lib/utils"
import { useFillFreeTime } from "@/pages/availability/use-fill-free-time"
import { useTexts } from "@/texts"

const MENU_ITEM = "pointer-coarse:min-h-11"

/** One person in the club. Nobody changes their own role here, so a club never loses its last admin by accident. */
export function MemberRow({
  wid,
  member,
  isMe,
  canManage,
  linkWorks,
  note,
  invitations,
  onAddToShow,
  pick,
}: {
  wid: string
  member: MemberDto
  isMe: boolean
  /** Club admins: roles and removing. */
  canManage: boolean
  /** The club has an invite link that lets people in. Removing somebody turns it off. */
  linkWorks: boolean
  /** Which shows they are in, or why a search found them. */
  note: string | null
  /** The ids of those they have invited who have not joined yet. Only club admins know them. */
  invitations: string[]
  /** Left out when they are in every show of the reader. */
  onAddToShow?: () => void
  /** While several people are being picked: a tap anywhere on the row picks this one. */
  pick?: { checked: boolean; onToggle: () => void }
}) {
  const { common, freeTime, people } = useTexts("club")
  const { person: t, role: roles } = people
  const [updateMember] = useUpdateMemberMutation()
  const [removeMember, { isLoading: removing }] = useRemoveMemberMutation()
  const [takeBack] = useTakeBackInvitationsMutation()
  const fillFreeTime = useFillFreeTime()
  const [confirming, setConfirming] = useState(false)
  const [withInvitations, setWithInvitations] = useState(false)
  const withId = useId()
  const withWhyId = useId()
  const [failed, setFailed] = useState<{
    removing: boolean
    error: unknown
  }>()
  const invited = member.status === "invited"
  const isAdmin = member.role === "admin"
  // The name of someone who has not joined is only the first half of their address.
  const name = (invited && member.email) || member.name
  const removal = invited ? people.uninvite : people.remove

  const changeRole = async (role: Role) => {
    setFailed(undefined)
    try {
      await updateMember({ wid, memberId: member.id, body: { role } }).unwrap()
      if (role === "admin")
        notify.success(roles.given({ name }), roles.givenMore)
      else notify.success(roles.taken({ name }))
    } catch (error) {
      if (!notify.refused(error, roles.failed))
        setFailed({ removing: false, error })
    }
  }

  const askToRemove = () => {
    setWithInvitations(false)
    setConfirming(true)
  }
  const remove = async () => {
    setFailed(undefined)
    try {
      await removeMember({ wid, memberId: member.id }).unwrap()
    } catch (error) {
      if (!notify.refused(error, removal.failed))
        setFailed({ removing: true, error })
      return setConfirming(false)
    }
    setConfirming(false)
    // After the removal, because until then they could invite again. One message for both: a second one would hide it.
    const withdrawn = withInvitations ? await withdraw() : null
    notify.success(
      removal.done({ name }),
      people.remove.doneMore({
        withdrawn: withdrawn ?? 0,
        // Someone who has not joined does not know the link, so it stays on.
        linkOff: linkWorks && !invited,
      })
    )
  }
  /** Answers with how many there were. null: it did not work, which has a message of its own, because the row is gone. */
  const withdraw = async (): Promise<number | null> => {
    try {
      const { takenBackIds } = await takeBack({
        wid,
        memberIds: invitations,
      }).unwrap()
      return takenBackIds.length
    } catch (error) {
      notify.failed(error, people.takeBack.failed, {
        retry: () => void withdrawAgain(),
      })
      return null
    }
  }
  const withdrawAgain = async () => {
    const withdrawn = await withdraw()
    if (withdrawn !== null) notify.success(people.takeBack.done(withdrawn))
  }

  const person = (
    <>
      {invited ? (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-dashed border-input text-muted-foreground">
          <Mail className="size-4" aria-hidden="true" />
        </span>
      ) : (
        <MemberAvatar
          name={member.name}
          avatarUrl={member.avatarUrl}
          size="lg"
        />
      )}
      <span className="block min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2">
          <span
            className={cn("max-w-full truncate", !invited && "font-semibold")}
          >
            {name}
          </span>
          {isMe && (
            <span className="text-sm text-muted-foreground">{t.you}</span>
          )}
          {isAdmin && <Badge variant="secondary">{t.clubAdmin}</Badge>}
        </span>
        {!invited && (
          <span className="block text-sm text-pretty break-words text-muted-foreground">
            {member.capabilities.join(", ") || t.noParts}
          </span>
        )}
        {note && (
          <span className="block text-sm text-pretty wrap-anywhere text-muted-foreground">
            {note}
          </span>
        )}
      </span>
    </>
  )

  if (pick)
    return (
      <li>
        <label className="-mx-2 flex min-h-16 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted has-data-checked:bg-muted">
          {person}
          <Checkbox
            aria-label={name}
            checked={pick.checked}
            onCheckedChange={pick.onToggle}
            className="size-5"
          />
        </label>
      </li>
    )

  return (
    <li className="@container/member py-2">
      {/* Very large text: the buttons move under the words. */}
      <div className="flex min-h-12 items-center gap-x-3 @max-[18rem]/member:flex-wrap">
        {person}
        <div
          className={cn(
            "flex shrink-0 items-center gap-3 @max-[18rem]/member:basis-full @max-[18rem]/member:justify-end",
            !canManage && "-me-2"
          )}
        >
          {onAddToShow && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={t.addToShowSpoken({ name })}
              onClick={onAddToShow}
            >
              <UserPlus data-icon="inline-start" aria-hidden="true" />
              <span>
                {t.addToShow({
                  wide: (words) => (
                    <span className="max-sm:hidden">{words}</span>
                  ),
                })}
              </span>
            </Button>
          )}
          {canManage && !isMe && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="-mx-2"
                    aria-label={common.moreFor({ name })}
                  />
                }
              >
                <MoreHorizontal aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {member.email && (
                  <DropdownMenuItem
                    className={MENU_ITEM}
                    onClick={() => void copyValue(member.email ?? "")}
                  >
                    {t.copyEmail}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() => fillFreeTime([{ memberId: member.id, name }])}
                >
                  {freeTime.fill.full}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() => void changeRole(isAdmin ? "member" : "admin")}
                >
                  {isAdmin ? roles.take : roles.give}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className={MENU_ITEM}
                  variant="destructive"
                  onClick={askToRemove}
                >
                  {removal.button}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      {failed && (
        <div role="alert" className="ps-13">
          <FieldError
            message={problemMessage(
              failed.error,
              failed.removing ? removal.failed : roles.failed
            )}
          />
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={removal.question({ name })}
        description={removal.text({ name, linkWorks })}
        confirmLabel={removal.button}
        cancelLabel={removal.keep}
        destructive
        pending={removing}
        typeToConfirm={invited ? undefined : member.name}
        onConfirm={() => void remove()}
      >
        {invitations.length > 0 && (
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
            <Checkbox
              aria-labelledby={withId}
              aria-describedby={withWhyId}
              checked={withInvitations}
              onCheckedChange={setWithInvitations}
              className="mt-0.5 size-5"
            />
            <span className="min-w-0 wrap-anywhere">
              <span id={withId}>
                {people.remove.withInvitations({ name, n: invitations.length })}
              </span>
              <span
                id={withWhyId}
                className="block text-sm text-pretty text-muted-foreground"
              >
                {people.remove.withInvitationsWhy(invitations.length)}
              </span>
            </span>
          </label>
        )}
      </ConfirmDialog>
    </li>
  )
}
