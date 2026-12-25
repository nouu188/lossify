import { useState, useSyncExternalStore } from "react"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { onAsked, whatIsAsked } from "@/features/backstage/ask-before-sign-out"
import { useTexts } from "@/texts"

/** The one question before signing out, wherever that was pressed: some pictures are only on this device. */
export function SignOutQuestion() {
  const { signOut: t } = useTexts().backstage
  const asked = useSyncExternalStore(onAsked, whatIsAsked)
  // Its words stay while it closes.
  const [count, setCount] = useState(0)
  if (asked && asked.count !== count) setCount(asked.count)
  if (count === 0) return null
  return (
    <ConfirmDialog
      destructive
      open={asked !== null}
      onOpenChange={(open) => !open && asked?.answer(false)}
      title={t.title(count)}
      description={t.why(count)}
      cancelLabel={t.stay}
      confirmLabel={t.go}
      onConfirm={() => asked?.answer(true)}
    />
  )
}
