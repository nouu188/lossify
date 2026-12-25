import type { ComponentProps } from "react"

import { homeApi } from "@/app/api/endpoints/home"
import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import { loadPanel } from "@/features/ai/load-panel"

/** Opens the assistant's window. */
export function AskButton({
  open,
  ...props
}: ComponentProps<"button"> & { open: boolean }) {
  const dispatch = useAppDispatch()
  const { workspaceId } = useSession()
  /** The window, and the answer that is open in it. */
  const prepare = () => {
    void loadPanel().catch(() => undefined)
    if (workspaceId)
      dispatch(
        homeApi.util.prefetch("getHome", workspaceId, { ifOlderThan: 60 })
      )
  }
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      onPointerEnter={prepare}
      onFocus={prepare}
      {...props}
    />
  )
}
