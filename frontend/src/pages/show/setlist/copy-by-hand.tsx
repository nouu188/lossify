import type { RefObject } from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { useTexts } from "@/texts"

/** The setlist as text to mark and copy, where the browser does not let a button do it. */
export function CopyByHand({
  text,
  onClose,
  opener,
}: {
  /** null: closed. */
  text: string | null
  onClose: () => void
  opener: RefObject<HTMLButtonElement | null>
}) {
  const { byHand: t } = useTexts("show").setlist
  return (
    <Dialog open={text !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent finalFocus={opener}>
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.why}</DialogDescription>
        </DialogHeader>
        <Textarea
          readOnly
          aria-label={t.text}
          value={text ?? ""}
          className="h-72 max-h-[50dvh] text-sm"
          onFocus={(event) => event.currentTarget.select()}
        />
      </DialogContent>
    </Dialog>
  )
}
