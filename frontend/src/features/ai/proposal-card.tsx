import { ArrowRight, Check, TriangleAlert } from "lucide-react"

import {
  useApplyAiProposalMutation,
  useDiscardAiProposalMutation,
} from "@/app/api/endpoints/ai"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import type { AiProposalDto } from "@/contracts/ai"
import { useNow } from "@/hooks/use-now"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

const strong = (words: string) => (
  <strong className="font-semibold">{words}</strong>
)

/** A change the AI prepared. Only the person's tap writes it, with their own permissions. */
export function ProposalCard({
  proposal,
  workspaceId,
  locked,
}: {
  proposal: AiProposalDto
  workspaceId: string
  /** An answer is being written. Using a suggestion reads the chat again, and the server stores the answer when it ends. */
  locked: boolean
}) {
  const { suggestion: t } = useTexts("ai").assistant
  const now = useNow()
  const [apply, applying] = useApplyAiProposalMutation()
  const [discard, discarding] = useDiscardAiProposalMutation()
  // The answer to the tap comes before the chat has been read again.
  const saved = (applying.data ?? discarding.data ?? proposal).status
  const status =
    saved === "pending" && Date.parse(proposal.expiresAt) <= now
      ? "expired"
      : saved

  const run = async (action: typeof apply | typeof discard) => {
    try {
      await action({ wid: workspaceId, proposalId: proposal.id }).unwrap()
    } catch (error) {
      notify.failed(error, t.failed)
    }
  }

  return (
    <section
      aria-label={proposal.title}
      className="w-full rounded-xl border border-foreground/25 p-3.5"
    >
      {status === "pending" && (
        <p className="text-xs text-muted-foreground">{t.pending}</p>
      )}
      <h3 className="mt-0.5 text-base leading-snug font-bold text-pretty">
        {proposal.title}
      </h3>
      <dl className="mt-2 grid gap-1.5">
        {proposal.changes.map((change) => (
          <div
            key={change.label}
            className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2"
          >
            <dt className="text-muted-foreground">{change.label}</dt>
            <dd className="min-w-0 wrap-anywhere">
              {change.before === null
                ? strong(change.after)
                : t.change({
                    before: change.before,
                    after: strong(change.after),
                    faint: (words) => (
                      <span className="text-muted-foreground">{words}</span>
                    ),
                    spoken: (words) => <span className="sr-only">{words}</span>,
                    arrow: (words) => (
                      <ArrowRight
                        className="mx-1.5 inline size-3.5"
                        aria-label={words}
                      />
                    ),
                  })}
            </dd>
          </div>
        ))}
      </dl>
      {proposal.warnings.map((warning) => (
        <p
          key={warning}
          className="mt-2 flex items-start gap-2 text-warning-text"
        >
          <TriangleAlert
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          {warning}
        </p>
      ))}
      {status === "pending" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <PendingButton
            size="sm"
            pending={applying.isLoading}
            pendingLabel={t.applying}
            blocked={locked || discarding.isLoading}
            onClick={() => void run(apply)}
          >
            {t.apply}
          </PendingButton>
          <Button
            size="sm"
            variant="ghost"
            disabled={locked || applying.isLoading}
            onClick={() => void run(discard)}
          >
            {t.discard}
          </Button>
        </div>
      ) : (
        <p className="mt-2.5 flex items-center gap-1.5 font-medium text-muted-foreground">
          {status === "applied" && (
            <Check className="size-4 text-success-text" aria-hidden="true" />
          )}
          {t[status]}
        </p>
      )}
    </section>
  )
}
