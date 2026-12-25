import { toast } from "@/lib/toasts"
import { isRefusal, mayWorkLater, problemMessage } from "@/lib/problem"
import { textsNow } from "@/texts"

let undoToastId: string | undefined

/** The button does its one thing and takes the toast with it: what it said is out of date by then. */
function closingAction(label: string, run: () => void, id: () => string) {
  return {
    children: label,
    onClick: () => {
      toast.close(id())
      run()
    },
  }
}

/** Toast helpers. */
export const notify = {
  success(title: string, description?: string) {
    toast.add({ title, description, type: "success", timeout: 4000 })
  },
  /**
   * Answers with the way to take it away. `onClose`: it is gone, however that came. `instead`: another way to the same
   * thing, where trying again would not help.
   */
  error(
    title: string,
    options?: {
      retry?: () => void
      instead?: { label: string; run: () => void }
      onClose?: () => void
    }
  ): () => void {
    const action = options?.retry
      ? { label: textsNow().common.retry, run: options.retry }
      : options?.instead
    const id: string = toast.add({
      title,
      type: "error",
      timeout: 8000,
      onClose: options?.onClose,
      actionProps: action && closingAction(action.label, action.run, () => id),
    })
    return () => toast.close(id)
  },
  /** What a request that failed says. "Try again" is only offered where it can help: a refusal stays a refusal. */
  failed(error: unknown, fallback: string, options?: { retry?: () => void }) {
    notify.error(
      problemMessage(error, fallback),
      mayWorkLater(error) ? options : undefined
    )
  },
  /**
   * For a form that shows its own errors. A refusal can take the form away, so it is said out here. False when it was
   * something else, which the form says beside what was typed.
   */
  refused(error: unknown, fallback: string): boolean {
    if (!isRefusal(error)) return false
    notify.failed(error, fallback)
    return true
  },
  /** Only one undo toast at a time: the previous one is closed first. Answers with the way to take it away. */
  undo(title: string, onUndo: () => void, description?: string): () => void {
    if (undoToastId) toast.close(undoToastId)
    const id: string = toast.add({
      title,
      description,
      type: "info",
      timeout: 10000,
      actionProps: closingAction(textsNow().common.undo, onUndo, () => id),
    })
    undoToastId = id
    return () => toast.close(id)
  },
  /**
   * One line about something that is still going on: it can change while it stands. `action`: the one thing to do about
   * it. Answers with the way to change the line, or with null to take it away; it does nothing once the toast is gone.
   */
  line(
    title: string,
    action?: { label: string; run: () => void },
    onClose?: () => void
  ): (title: string | null) => void {
    if (undoToastId) toast.close(undoToastId)
    const id: string = toast.add({
      title,
      type: "info",
      timeout: 10000,
      onClose,
      actionProps: action && closingAction(action.label, action.run, () => id),
    })
    undoToastId = id
    return (next) => {
      if (undoToastId !== id) return
      if (next === null) toast.close(id)
      else toast.update(id, { title: next })
    }
  },
  /** Somebody else uses this device now. "Undo" would still be about the person before. */
  clear() {
    toast.close()
  },
}
