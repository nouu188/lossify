import { useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { cleanName } from "@/contracts/logic"
import { isSecondClick } from "@/lib/second-click"
import { useTexts } from "@/texts"

const nameField = () => document.getElementById("confirm-type")

/**
 * Confirm a removal. Action labels name the outcome ("Remove Lan" / "Keep
 * Lan"). With `typeToConfirm` the user must type the exact text first; the
 * confirm stays focusable (aria-disabled) until it matches.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  pending = false,
  typeToConfirm,
  finalFocus,
  dark,
  onConfirm,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
  pending?: boolean
  typeToConfirm?: string
  /** For a button that goes away with what it confirmed. null: back to the button, as always. */
  finalFocus?: () => HTMLElement | null
  /** Over a page that is dark in either theme. */
  dark?: boolean
  onConfirm: () => void
  /** Something else to choose with it. */
  children?: ReactNode
}) {
  const t = useTexts()
  const [typed, setTyped] = useState("")
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    // Also when the caller closed it after a refusal: nobody finds the name filled in the next time.
    setWasOpen(open)
    setTyped("")
  }
  // Phones and computers write "ệ" in different ways that look the same, and nobody can type what nobody sees.
  const matches =
    typeToConfirm === undefined || cleanName(typed) === cleanName(typeToConfirm)

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      // A checkbox in front of the field would take the first space of the name that somebody types straight away.
      initialFocus={typeToConfirm === undefined ? undefined : nameField}
      finalFocus={finalFocus}
      dark={dark}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {cancelLabel ?? t.common.cancel}
          </Button>
          <PendingButton
            variant={destructive ? "destructive" : "default"}
            pending={pending}
            blocked={!matches}
            // It can open right under a pointer that clicks twice out of habit.
            onClick={(event) => !isSecondClick(event) && onConfirm()}
          >
            {confirmLabel}
          </PendingButton>
        </>
      }
    >
      {children}
      {typeToConfirm !== undefined && (
        <div className="grid gap-1.5">
          <label
            htmlFor="confirm-type"
            className="text-sm text-muted-foreground"
          >
            {t.common.typeToConfirm({
              name: (
                <span className="font-medium wrap-anywhere text-foreground">
                  {typeToConfirm}
                </span>
              ),
            })}
          </label>
          <Input
            id="confirm-type"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
      )}
    </ResponsiveDialog>
  )
}
