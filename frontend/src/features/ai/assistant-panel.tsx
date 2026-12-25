import { Dialog } from "@base-ui/react/dialog"
import { X } from "lucide-react"
import { useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import type { AiStatusDto } from "@/contracts/ai"
import { AiMark } from "@/features/ai/ai-mark"
import { Chat } from "@/features/ai/chat"
import { ChatMenu } from "@/features/ai/chat-menu"
import { ConsentForm } from "@/features/ai/consent-form"
import { QuickAnswers } from "@/features/ai/quick-answers"
import { useAssistant } from "@/features/ai/use-assistant"
import { useIsMobile } from "@/hooks/use-mobile"
import { useTexts } from "@/texts"

interface PanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Missing when it could not be loaded. Then there are quick answers, from what is on the device. */
  status: AiStatusDto | undefined
  workspaceId: string
  spaceId: string | undefined
}

/** A chat once the person agreed to it; quick answers without AI until then, or when the club has no AI. */
export function AssistantPanel(props: PanelProps) {
  const { status } = props
  return status?.configured && status.enabled && status.consentedAt !== null ? (
    <ChatPanel {...props} status={status} />
  ) : (
    <QuickPanel {...props} />
  )
}

function ChatPanel({
  open,
  onOpenChange,
  status,
  workspaceId,
  spaceId,
}: PanelProps & { status: AiStatusDto }) {
  // Lives here, outside the window: closing the panel does not stop an answer.
  const assistant = useAssistant(workspaceId, spaceId)
  return (
    <Shell
      open={open}
      onOpenChange={onOpenChange}
      mark={<AiMark busy={assistant.running} />}
      badge
      actions={
        <ChatMenu
          workspaceId={workspaceId}
          assistant={assistant}
          onNavigate={() => onOpenChange(false)}
        />
      }
    >
      <Chat
        workspaceId={workspaceId}
        spaceId={spaceId}
        status={status}
        assistant={assistant}
      />
    </Shell>
  )
}

function QuickPanel({
  open,
  onOpenChange,
  status,
  workspaceId,
  spaceId,
}: PanelProps) {
  const [asking, setAsking] = useState(false)
  const leave = () => onOpenChange(false)
  if (asking) {
    return (
      <Shell open={open} onOpenChange={onOpenChange} mark={<AiMark />} badge>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] text-base md:text-sm">
          <ConsentForm onDecline={() => setAsking(false)} onNavigate={leave} />
        </div>
      </Shell>
    )
  }
  return (
    <Shell open={open} onOpenChange={onOpenChange} mark={<AiMark />}>
      <QuickAnswers
        status={status}
        workspaceId={workspaceId}
        spaceId={spaceId}
        onTurnOn={() => setAsking(true)}
        onNavigate={leave}
      />
    </Shell>
  )
}

/** A window in the corner on desktop, so the page stays usable next to it; a sheet on phones. */
function Shell({
  open,
  onOpenChange,
  mark,
  badge = false,
  actions,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  mark: ReactNode
  /** Says at all times that an AI answers. */
  badge?: boolean
  actions?: ReactNode
  children: ReactNode
}) {
  const t = useTexts("ai")
  const isMobile = useIsMobile()
  const Title = isMobile ? DrawerTitle : Dialog.Title
  const content = (
    <>
      {/* With very large text the buttons go under the title. */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-2.5 border-b py-2.5 pr-2.5 pl-4">
        {mark}
        <Title className="font-poster text-xl leading-none whitespace-nowrap">
          {badge ? t.assistant.title : t.assistant.quickTitle}
        </Title>
        {badge && (
          <span className="rounded-full bg-foreground px-2 py-0.5 text-xs font-bold text-background">
            AI
          </span>
        )}
        <span className="ml-auto flex items-center gap-2.5">
          {actions}
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.common.close}
            onClick={() => onOpenChange(false)}
          >
            <X aria-hidden="true" />
          </Button>
        </span>
      </header>
      {children}
    </>
  )

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="h-[88dvh] [--drawer-content-max-height:88dvh]">
          {content}
        </DrawerContent>
      </Drawer>
    )
  }
  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      disablePointerDismissal
    >
      <Dialog.Portal>
        <Dialog.Popup className="fixed right-[calc(1.5rem+var(--dock-beside))] bottom-6 z-40 flex h-[min(42rem,calc(100dvh-3rem))] w-104 origin-bottom-right flex-col overflow-hidden rounded-2xl border bg-popover text-sm text-popover-foreground shadow-lg transition-[transform,opacity] duration-(--duration-base) ease-(--ease-out) outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-90 data-starting-style:opacity-0 print:hidden">
          {content}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
