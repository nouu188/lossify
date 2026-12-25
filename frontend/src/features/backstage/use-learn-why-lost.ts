import { useEffect } from "react"

import { api } from "@/app/api/base-api"
import { useAppDispatch } from "@/app/hooks"

/** Not again and again: what is lost for another reason stays lost. */
const AGAIN_MS = 10_000
let askedAt = -AGAIN_MS

/**
 * A picture did not load, and an <img> cannot say why. The list can: the server has perhaps sent as many pictures as it may
 * this month since the page was opened.
 */
export function useLearnWhyLost(isLost: boolean) {
  const dispatch = useAppDispatch()
  useEffect(() => {
    if (!isLost || performance.now() - askedAt < AGAIN_MS) return
    askedAt = performance.now()
    dispatch(api.util.invalidateTags(["Backstage"]))
  }, [isLost, dispatch])
}
