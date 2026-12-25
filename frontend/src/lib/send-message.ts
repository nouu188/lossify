import { canShare, copyText, sendText } from "@/lib/clipboard"
import { notify } from "@/lib/notify"
import { textsNow } from "@/texts"
import type { Send } from "@/texts/values"

/** "Share a reminder" on a phone, "Copy a reminder" elsewhere. Never "Send": whether it was sent, nobody here knows. */
export const sendLabel = (what: Send) => (canShare() ? what.share : what.copy)

const cannotCopy = (retry: () => void) =>
  notify.error(textsNow().shared.cannotCopy, { retry })

/**
 * Shares or copies a message for other people and says what to do next. Call it straight from the tap. False: they closed
 * the phone's sheet, or it did not work.
 */
export async function sendMessage(text: string): Promise<boolean> {
  const result = await sendText(text)
  // After sharing the phone has already shown it, and closing its sheet is an answer too.
  if (result === "copied") notify.success(textsNow().shared.copiedToSend)
  if (result === "failed") cannotCopy(() => void sendMessage(text))
  return result === "copied" || result === "shared"
}

/** Copies a plain value, such as a link. */
export async function copyValue(text: string) {
  if (await copyText(text)) notify.success(textsNow().shared.copied)
  else cannotCopy(() => void copyValue(text))
}
