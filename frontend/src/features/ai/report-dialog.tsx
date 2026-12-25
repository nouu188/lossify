import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { useState } from "react"

import { useReportAiMessageMutation } from "@/app/api/endpoints/ai"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Checkbox } from "@/components/ui/checkbox"
import { AI_REPORT_REASONS, type AiReportReason } from "@/contracts/ai"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

export function ReportDialog({
  workspaceId,
  conversationId,
  messageId,
  onClose,
}: {
  workspaceId: string
  conversationId: string
  messageId: string
  onClose: () => void
}) {
  const { report: t } = useTexts("ai").assistant
  const [report, { isLoading }] = useReportAiMessageMutation()
  const [reason, setReason] = useState<AiReportReason>("wrong")
  const [includeText, setIncludeText] = useState(false)

  const submit = async () => {
    try {
      await report({
        wid: workspaceId,
        body: { conversationId, messageId, reason, includeText },
      }).unwrap()
      notify.success(t.done)
      onClose()
    } catch (error) {
      notify.failed(error, t.failed)
    }
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t.title}
      description={t.goesTo}
      footer={
        <PendingButton
          pending={isLoading}
          pendingLabel={t.sending}
          onClick={() => void submit()}
        >
          {t.send}
        </PendingButton>
      }
    >
      <RadioGroup
        value={reason}
        onValueChange={(next) => setReason(next as AiReportReason)}
        aria-label={t.reason}
        className="grid"
      >
        {AI_REPORT_REASONS.map((value) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center gap-3 text-base md:text-sm"
          >
            <Radio.Root
              value={value}
              className="flex size-5 items-center justify-center rounded-full border border-input data-checked:border-foreground"
            >
              <Radio.Indicator className="size-2.5 rounded-full bg-foreground" />
            </Radio.Root>
            {t.reasons[value]}
          </label>
        ))}
      </RadioGroup>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base md:text-sm">
        <Checkbox
          checked={includeText}
          onCheckedChange={(checked) => setIncludeText(checked === true)}
          className="size-5"
        />
        {t.withText}
      </label>
    </ResponsiveDialog>
  )
}
