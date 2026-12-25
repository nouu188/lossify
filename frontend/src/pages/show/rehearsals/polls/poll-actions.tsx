import { CalendarX2, Copy, MoreHorizontal, Share } from "lucide-react"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { RehearsalPollDto } from "@/contracts/api"
import { useCameFrom } from "@/hooks/use-way-back"
import { canShare } from "@/lib/clipboard"
import { pollNameInside } from "@/lib/polls"
import { sendLabel, sendMessage } from "@/lib/send-message"
import type { usePollActions } from "@/pages/show/rehearsals/polls/use-poll-actions"
import { useTexts } from "@/texts"

/** In the same corner as on a rehearsal that has a time. */
export function PollActions({
  poll,
  actions,
}: {
  poll: RehearsalPollDto
  actions: ReturnType<typeof usePollActions>
}) {
  const t = useTexts("show")
  const cameFrom = useCameFrom()
  const name = pollNameInside(t, poll)
  const Icon = canShare() ? Share : Copy
  return (
    <div className="absolute top-3 -right-2 flex items-center @max-[12rem]:static pointer-coarse:top-1">
      <Button
        variant="ghost"
        size="sm"
        nativeButton={false}
        render={
          <Link
            to={`/app/shows/${poll.spaceId}/rehearsals/choosing/${poll.id}/edit`}
            state={cameFrom}
            aria-label={t.polls.edit({ name })}
          />
        }
      >
        {t.common.edit}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t.polls.more({ name })}
            />
          }
        >
          <MoreHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {poll.times.length > 0 && (
            <>
              <DropdownMenuItem
                onClick={() => void sendMessage(actions.messageFor(poll))}
              >
                <Icon aria-hidden="true" />
                {sendLabel(t.shared.send.times)}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem
            variant="destructive"
            onClick={() => actions.requestCancel(poll)}
          >
            <CalendarX2 aria-hidden="true" />
            {t.rehearsals.removal.cancel.action}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
