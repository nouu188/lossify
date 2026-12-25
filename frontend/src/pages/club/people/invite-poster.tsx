import { MoreHorizontal } from "lucide-react"
import { useRef, useState } from "react"

import {
  useDisableInviteLinkMutation,
  useResetInviteLinkMutation,
} from "@/app/api/endpoints/workspace"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { InkPoster } from "@/components/shared/ink-poster"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { InviteDto } from "@/contracts/api"
import { coverFor } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { chatLinks } from "@/lib/chat-links"
import { workingLink } from "@/lib/invites"
import { notify } from "@/lib/notify"
import { CopyInviteButton } from "@/pages/club/copy-invite-button"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useTexts } from "@/texts"

/** The page's poster: the link that brings new people in. Low: most visits are for the people under it. */
export function InvitePoster({
  wid,
  clubName,
  invite,
  canChange,
  onPost,
}: {
  wid: string
  clubName: string
  invite: InviteDto | null
  /** Club admins: a new link, on and off. Everyone else only sees a link that works, to share it. */
  canChange: boolean
  /** Opens the text for a public post, which has a link of its own. Left out for those who cannot use it. */
  onPost?: () => void
}) {
  const { common, people } = useTexts("club")
  const t = people.invite
  const format = useFormat()
  const [createLink, { isLoading: creating }] = useResetInviteLinkMutation()
  const [disableLink, { isLoading: disabling }] = useDisableInviteLinkMutation()
  const [confirming, setConfirming] = useState<"new" | "off" | null>(null)
  const link = workingLink(invite)
  // Turning it off takes the menu away, with the focus on it.
  const heading = useRef<HTMLHeadingElement>(null)
  useFocusAfterRemoval(link ? 1 : 0, heading)

  const makeNew = async () => {
    try {
      await createLink(wid).unwrap()
      setConfirming(null)
      notify.success(t.renew.done)
    } catch (error) {
      notify.failed(error, t.renew.failed, {
        retry: () => void makeNew(),
      })
    }
  }

  const turnOff = async () => {
    try {
      await disableLink(wid).unwrap()
      setConfirming(null)
      notify.success(t.turnOff.done)
    } catch (error) {
      notify.failed(error, t.turnOff.failed, {
        retry: () => void turnOff(),
      })
    }
  }

  return (
    <>
      <InkPoster
        cover={coverFor(clubName)}
        low
        className="max-md:-mx-4 max-md:-mt-6 md:rounded-cover"
        footer={
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {link && (
              <div className="flex items-center gap-2">
                {/* Cut off at the end only for the eye: selecting it takes all of it. */}
                <p className="min-w-0 flex-1 truncate text-lg font-semibold select-all">
                  {chatLinks.join(link.code)}
                </p>
                {canChange && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ink-ghost"
                          size="icon"
                          className="-me-2"
                          aria-label={t.change}
                        />
                      }
                    >
                      <MoreHorizontal aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuItem
                        className="pointer-coarse:min-h-11"
                        onClick={() => setConfirming("new")}
                      >
                        {t.renew.button}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="pointer-coarse:min-h-11"
                        onClick={() => setConfirming("off")}
                      >
                        {t.turnOff.button}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {(link || canChange) && (
                <CopyInviteButton
                  wid={wid}
                  invite={invite}
                  label={
                    link
                      ? common.copyLink
                      : invite
                        ? t.renewAndCopy
                        : t.turnOnAndCopy
                  }
                />
              )}
              {onPost && (
                <Button variant="ink-outline" onClick={onPost}>
                  {people.post.open}
                </Button>
              )}
            </div>
          </div>
        }
      >
        <h2
          ref={heading}
          tabIndex={-1}
          className="font-poster text-title outline-none"
        >
          {common.invitePeople}
        </h2>
        <p className="mt-2 max-w-md text-pretty md:text-lg">
          {link
            ? t.works({
                until: format.dayOf(link.expiresAt),
                canPost: onPost !== undefined,
              })
            : invite
              ? t.expired
              : t.off}
        </p>
      </InkPoster>

      <ConfirmDialog
        open={confirming === "new"}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={t.renew.question}
        description={t.renew.text}
        confirmLabel={t.renew.confirm}
        cancelLabel={t.renew.keep}
        pending={creating}
        onConfirm={() => void makeNew()}
      />
      <ConfirmDialog
        open={confirming === "off"}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={t.turnOff.question}
        description={t.turnOff.text}
        confirmLabel={t.turnOff.confirm}
        cancelLabel={t.turnOff.keep}
        pending={disabling}
        finalFocus={() => (link ? null : heading.current)}
        onConfirm={() => void turnOff()}
      />
    </>
  )
}
