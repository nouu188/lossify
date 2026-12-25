import { Copy, Share } from "lucide-react"
import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import { canShare } from "@/lib/clipboard"
import { copyValue, sendLabel, sendMessage } from "@/lib/send-message"
import { useTexts } from "@/texts"
import type { Send } from "@/texts/values"

/**
 * Takes a text along. A message for other people says `what` it is: "Share a reminder" on a phone, "Copy a reminder"
 * elsewhere (`t.shared.send`). A plain value, such as a link, only has a `label` and is always copied.
 */
export function CopyButton({
  text,
  what,
  label,
  variant = "outline",
  size = "sm",
  onSent,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick" | "children"> & {
  text: string
  /** The message has been shared or copied. */
  onSent?: () => void
} & ({ what: Send; label?: never } | { what?: never; label?: string })) {
  const t = useTexts()
  const Icon = what && canShare() ? Share : Copy
  const take = async () => {
    if (!what) return copyValue(text)
    if (await sendMessage(text)) onSent?.()
  }
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={() => void take()}
      {...props}
    >
      <Icon data-icon="inline-start" aria-hidden="true" />
      {what ? sendLabel(what) : (label ?? t.shared.copy)}
    </Button>
  )
}
