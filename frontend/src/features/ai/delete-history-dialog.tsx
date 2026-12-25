import { useDeleteAiHistoryMutation } from "@/app/api/endpoints/ai"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

export function DeleteHistoryDialog({
  workspaceId,
  onClose,
}: {
  workspaceId: string
  onClose: () => void
}) {
  const t = useTexts("ai")
  const words = t.assistant.deleteChats
  const [deleteHistory, { isLoading }] = useDeleteAiHistoryMutation()
  const confirm = async () => {
    try {
      await deleteHistory(workspaceId).unwrap()
      notify.success(words.done)
      onClose()
    } catch (error) {
      notify.failed(error, words.failed)
    }
  }
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={words.title}
      description={words.why}
      confirmLabel={words.confirm}
      cancelLabel={t.common.keepIt}
      destructive
      pending={isLoading}
      onConfirm={() => void confirm()}
    />
  )
}
