import { useRef, useState } from "react"

import { CloseOnBack } from "@/components/ui/close-on-back"

interface Actions {
  close: () => void
  unmount: () => void
}

/**
 * For the root of everything that opens over a page: Back closes it and leaves the page where it is. `root` goes on
 * the root, and `back` stands beside it.
 */
export function useLayer<Details extends { isCanceled: boolean }>({
  open,
  onOpenChange,
}: {
  open?: boolean
  onOpenChange?: (open: boolean, details: Details) => void
}) {
  const actionsRef = useRef<Actions | null>(null)
  // Most menus and lists keep it to themselves, and tell it only on the way.
  const [isOpen, setIsOpen] = useState(false)
  return {
    root: {
      actionsRef,
      onOpenChange: (next: boolean, details: Details) => {
        onOpenChange?.(next, details)
        if (!details.isCanceled) setIsOpen(next)
      },
    },
    back: (open ?? isOpen) && (
      <CloseOnBack onBack={() => actionsRef.current?.close()} />
    ),
  }
}
