import { useEffect } from "react"

import { api } from "@/app/api/base-api"
import { useSavePortionMutation } from "@/app/api/endpoints/picture-sort"
import { useAppDispatch } from "@/app/hooks"
import { createSortQueue } from "@/pages/show/pictures/sort/sort-queue"
import { showsWaiting } from "@/pages/show/pictures/sort/sort-waiting"

/** The sorting page sends what it has when it goes. This is for what did not get through. */
const AFTER_MS = 2000

/**
 * Sends the answers of the sorting page that wait on this device, on whatever page the person is. Only loaded when there
 * are any, and only there while there is a connection.
 */
export default function AnswerSender() {
  const dispatch = useAppDispatch()
  const [save] = useSavePortionMutation()
  useEffect(() => {
    let stops: (() => void)[] = []
    const timer = setTimeout(() => {
      stops = showsWaiting().map((spaceId) => {
        const queue = createSortQueue({
          spaceId,
          send: (id, answers) =>
            save({ sid: spaceId, id, body: { answers } }).unwrap(),
          onChange: () => undefined,
        })
        const news = () =>
          void dispatch(
            api.util.invalidateTags([{ type: "PictureSort", id: spaceId }])
          )
        const stop = queue.start({ onSaved: news, onGone: news })
        void queue.flush()
        return stop
      })
    }, AFTER_MS)
    return () => {
      clearTimeout(timer)
      for (const stop of stops) stop()
    }
  }, [dispatch, save])
  return null
}
