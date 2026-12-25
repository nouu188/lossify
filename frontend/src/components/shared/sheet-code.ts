import { latePart } from "@/lib/late-part"

/** What a ResponsiveDialog is made of. */
export const sheetCode = latePart(async () => {
  const code = await import("@/components/shared/responsive-dialog-full")
  return code.ResponsiveDialogFull
})
