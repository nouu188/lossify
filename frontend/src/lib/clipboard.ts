/** Copies text. Falls back to a hidden textarea where the Clipboard API is unavailable. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Permission denied or insecure context: fall through to the textarea path.
  }

  const focused = document.activeElement
  try {
    const area = document.createElement("textarea")
    area.value = text
    area.setAttribute("readonly", "")
    area.style.position = "fixed"
    area.style.opacity = "0"
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand("copy")
    area.remove()
    if (focused instanceof HTMLElement) focused.focus()
    return ok
  } catch {
    return false
  }
}

/**
 * Copies a text that is still on its way. Call it straight from the tap: Safari refuses to copy after a wait, but takes
 * a promise. Rejects when the text does.
 */
export async function copyWhenReady(text: Promise<string>): Promise<boolean> {
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/plain": text.then((it) => new Blob([it], { type: "text/plain" })),
      }),
    ])
    return true
  } catch {
    return copyText(await text)
  }
}

/** Phones and tablets can hand a text straight to a chat app. On a laptop a copy is quicker than the system's window. */
export const canShare = () =>
  "share" in navigator && window.matchMedia("(pointer: coarse)").matches

/**
 * Hands a message over: to the phone's own share sheet where there is one, otherwise to the clipboard. Links stay
 * inside the text, because some chat apps drop either the text or a separate address.
 * Call it straight from the tap, with the text ready: browsers refuse to share after waiting for anything.
 */
export async function sendText(
  text: string
): Promise<"shared" | "copied" | "dismissed" | "failed"> {
  if (canShare()) {
    try {
      await navigator.share({ text })
      return "shared"
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return "dismissed"
      // Refused, or this phone cannot share text after all: copy it.
    }
  }
  return (await copyText(text)) ? "copied" : "failed"
}
