import { fieldMessage } from "@/lib/problem"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** Inline validation text under a field. Link it with aria-describedby. */
export function FieldError({
  id,
  message,
  className,
}: {
  id?: string
  message?: string
  className?: string
}) {
  const t = useTexts()
  if (!message) return null
  return (
    <p id={id} className={cn("text-xs text-destructive-text", className)}>
      {fieldMessage(t, message)}
    </p>
  )
}
