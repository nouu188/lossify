import { useEffect } from "react"

import { api } from "@/app/api/base-api"
import { useAppDispatch } from "@/app/hooks"
import {
  flush,
  onAnswer,
  whenPossible,
  type Became,
} from "@/features/backstage/queue"

/** This tab hears nothing from the server of what it did itself. */
export const refreshBackstage = (spaceId: string) =>
  api.util.invalidateTags(["Home", { type: "Backstage", id: spaceId }])

/** Sends what waits here, now and whenever there may be a connection again. */
export function useSending(userId: string | undefined) {
  const dispatch = useAppDispatch()
  useEffect(() => {
    if (!userId) return
    const go = () => void flush(userId).catch(() => undefined)
    const heard = (_id: string, spaceId: string, now: Became) => {
      if (now.is === "there") dispatch(refreshBackstage(spaceId))
    }
    const stopHearing = onAnswer(heard)
    const stop = whenPossible(go)
    go()
    return () => {
      stop()
      stopHearing()
    }
  }, [userId, dispatch])
}
