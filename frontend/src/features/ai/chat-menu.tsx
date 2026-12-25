import { Ellipsis } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router-dom"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DeleteHistoryDialog } from "@/features/ai/delete-history-dialog"
import type { Assistant } from "@/features/ai/use-assistant"
import { useTexts } from "@/texts"

export function ChatMenu({
  workspaceId,
  assistant,
  onNavigate,
}: {
  workspaceId: string
  assistant: Assistant
  onNavigate: () => void
}) {
  const { menu: t } = useTexts("ai").assistant
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const go = (to: string) => {
    onNavigate()
    navigate(to)
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" aria-label={t.label} />}
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            disabled={assistant.running || assistant.messages.length === 0}
            onClick={assistant.startNew}
          >
            {t.startNew}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={assistant.running}
            onClick={() => setDeleting(true)}
          >
            {t.deleteChats}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => go("/app/ai/about")}>
            {t.about}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => go("/app/me#assistant")}>
            {t.settings}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {deleting && (
        <DeleteHistoryDialog
          workspaceId={workspaceId}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  )
}
