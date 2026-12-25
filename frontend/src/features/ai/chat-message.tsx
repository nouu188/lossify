import { Check, Flag, TriangleAlert } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import type { AiMessageDto, AiToolName, AiToolUseDto } from "@/contracts/ai"
import { AiMark } from "@/features/ai/ai-mark"
import { AnswerText } from "@/features/ai/answer-text"
import { ProposalCard } from "@/features/ai/proposal-card"
import { ReportDialog } from "@/features/ai/report-dialog"
import { useTexts } from "@/texts"
import type { ReadTool } from "@/texts/en/ai/assistant"

const isProposal = (name: AiToolName): name is Exclude<AiToolName, ReadTool> =>
  name.startsWith("propose_")

export function ChatMessage({
  message,
  running,
  writing,
  workspaceId,
  conversationId,
}: {
  message: AiMessageDto
  /** An answer is being written, here or further down. */
  running: boolean
  /** It is this one. */
  writing: boolean
  workspaceId: string
  conversationId: string
}) {
  const { answer: t } = useTexts("ai").assistant
  const [reporting, setReporting] = useState(false)

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-secondary px-3.5 py-2 text-base wrap-anywhere whitespace-pre-line text-secondary-foreground md:text-sm">
          <span className="sr-only">{t.fromYou} </span>
          {message.text}
        </p>
      </div>
    )
  }
  return (
    <div className="grid justify-items-start gap-2.5">
      <span className="sr-only">{t.fromAi} </span>
      <Steps tools={message.tools} writing={writing && !message.text} />
      <AnswerText text={message.text} />
      {message.proposals.map((proposal) => (
        <ProposalCard
          key={proposal.id}
          proposal={proposal}
          workspaceId={workspaceId}
          locked={running}
        />
      ))}
      {message.outcome && message.outcome !== "complete" && (
        <p className="flex items-start gap-2 text-muted-foreground">
          {message.outcome !== "stopped" && (
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
          )}
          {t.ended[message.outcome]}
        </p>
      )}
      {!writing && message.text && (
        <Button
          variant="ghost"
          size="xs"
          className="-ml-2.5 text-muted-foreground"
          onClick={() => setReporting(true)}
        >
          <Flag aria-hidden="true" />
          {t.report}
        </Button>
      )}
      {reporting && (
        <ReportDialog
          workspaceId={workspaceId}
          conversationId={conversationId}
          messageId={message.id}
          onClose={() => setReporting(false)}
        />
      )}
    </div>
  )
}

/** What the AI read to answer, so people can judge the answer. */
function Steps({
  tools,
  writing,
}: {
  tools: AiToolUseDto[]
  writing: boolean
}) {
  const { answer: t } = useTexts("ai").assistant
  const now = tools.findLast((tool) => tool.state === "running")
  if (writing) {
    return (
      <p className="flex items-center gap-2 font-medium text-muted-foreground">
        <AiMark busy className="size-5" />
        {now ? t.doing(now.name) : t.thinking}
      </p>
    )
  }
  const seen = [
    ...new Set(
      tools
        .filter((tool) => tool.state === "done")
        .flatMap(({ name }) => (isProposal(name) ? [] : [name]))
    ),
  ]
  if (seen.length === 0) return null
  return (
    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
      <Check className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      {t.lookedAt(seen)}
    </p>
  )
}
