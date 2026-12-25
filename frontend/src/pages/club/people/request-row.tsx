import { MoreHorizontal } from "lucide-react"

import { MemberAvatar } from "@/components/shared/member-avatar"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { JoinRequestDto } from "@/contracts/api"
import { isSecondClick } from "@/lib/second-click"
import { copyValue } from "@/lib/send-message"
import { useTexts } from "@/texts"

const MENU_ITEM = "pointer-coarse:min-h-11"

/** Somebody who has asked to join. Looks like a member's row, because that is what it may become. */
export function RequestRow({
  request: { name, email, avatarUrl, capabilities, note, mark },
  acceptId,
  pending,
  onAccept,
  onDecline,
}: {
  request: JoinRequestDto
  /** For the keyboard, which goes on here when the row above is answered. */
  acceptId: string
  pending: boolean
  onAccept: () => void
  onDecline: () => void
}) {
  const { common, people } = useTexts("club")
  const { requests: t, person } = people

  return (
    <li className="@container/member py-2">
      <div className="flex min-h-12 items-center gap-x-3 @max-[18rem]/member:flex-wrap">
        <MemberAvatar name={name} avatarUrl={avatarUrl} size="lg" />
        <div className="min-w-0 flex-1">
          {/* In full: the given name comes last, and by it the admin knows who asks. */}
          <p className="font-semibold text-pretty wrap-anywhere">{name}</p>
          {mark && (
            <p className="text-sm font-medium text-pretty">
              {mark === "removed" ? t.removed : t.sameName}
            </p>
          )}
          <p className="text-sm text-pretty break-words text-muted-foreground">
            {capabilities.join(", ") || person.noParts}
          </p>
          {note && (
            <p className="text-sm text-pretty wrap-anywhere text-muted-foreground">
              “{note}”
            </p>
          )}
          {mark && (
            <p className="text-sm wrap-anywhere text-muted-foreground">
              {email}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-3 @max-[18rem]/member:basis-full @max-[18rem]/member:justify-end">
          <PendingButton
            id={acceptId}
            variant="outline"
            size="sm"
            className="pointer-coarse:min-h-11"
            aria-label={t.acceptSpoken({ name })}
            pending={pending}
            pendingLabel={t.accept}
            // The next row moves under the finger as soon as this one is gone.
            onClick={(event) => !isSecondClick(event) && onAccept()}
          >
            {t.accept}
          </PendingButton>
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
              <DropdownMenuItem
                className={MENU_ITEM}
                onClick={() => void copyValue(email)}
              >
                {person.copyEmail}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className={MENU_ITEM} onClick={onDecline}>
                {t.decline}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </li>
  )
}
