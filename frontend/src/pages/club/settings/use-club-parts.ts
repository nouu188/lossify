import { useEffect, useRef, useState } from "react"

import { useUpdateWorkspaceMutation } from "@/app/api/endpoints/workspace"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

type Change = (parts: string[]) => string[]

/**
 * The club's parts, saved after every change. The new list shows at once and is sent whole, one request
 * after the other, so quick moves can't arrive in the wrong order.
 */
export function useClubParts(wid: string, saved: string[]) {
  const { settings } = useTexts("club")
  const [update] = useUpdateWorkspaceMutation()
  const [draft, setDraft] = useState<string[] | null>(null)
  const queue = useRef(Promise.resolve())
  if (draft && draft.join("\n") === saved.join("\n")) setDraft(null)

  const parts = draft ?? saved
  // An undo can come seconds later and has to build on the list as it is then.
  const latest = useRef(parts)
  useEffect(() => {
    latest.current = parts
  }, [parts])

  const change = (apply: Change) => {
    const next = apply(latest.current)
    if (next === latest.current) return
    latest.current = next
    setDraft(next)
    queue.current = queue.current.then(async () => {
      try {
        await update({ wid, body: { parts: next } }).unwrap()
      } catch (error) {
        setDraft(null)
        notify.failed(error, settings.parts.failed, {
          retry: () => change(apply),
        })
      }
    })
  }

  return { parts, change, whenSaved: () => queue.current }
}
