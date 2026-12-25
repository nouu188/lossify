import { hasWaiting } from "@/features/backstage/here"
import { whenIdle } from "@/lib/when-idle"

/** What nobody sent for a week goes, also when nobody signs in on this device any more. */
export function dropOldPictures() {
  if (!hasWaiting()) return
  whenIdle(
    () =>
      void import("@/features/backstage/queue")
        .then(({ dropOld }) => dropOld())
        .catch(() => undefined)
  )
}
