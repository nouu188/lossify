import type { ComponentProps } from "react"

import { loadPanel } from "@/features/ai/load-panel"

/** Opens the assistant's window. */
export function AskButton({
  open,
  ...props
}: ComponentProps<"button"> & { open: boolean }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      onPointerEnter={() => void loadPanel()}
      {...props}
    />
  )
}
