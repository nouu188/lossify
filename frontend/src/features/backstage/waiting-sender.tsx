import { useEffect, useEffectEvent } from "react"
import { useNavigate } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { albumOf } from "@/features/backstage/album-path"
import { followed, heldOf, onAnswer } from "@/features/backstage/queue"
import { useSending } from "@/features/backstage/use-sending"
import { notify } from "@/lib/notify"
import { textsNow } from "@/texts"

/** Sends the pictures that wait on this device, on whatever page the person is. Only loaded when there are any. */
export default function WaitingSender() {
  const userId = useSession().me?.user.id
  const navigate = useNavigate()
  useSending(userId)
  const refused = useEffectEvent(async (spaceId: string) => {
    const stuck = (await heldOf(userId ?? "")).filter(
      (one) => one.spaceId === spaceId && one.state === "refused"
    )
    if (stuck.length === 0) return
    const { backstage: t } = textsNow()
    notify.error(t.stuck(stuck.length), {
      instead: { label: t.see, run: () => void navigate(albumOf(spaceId)) },
    })
  })
  useEffect(
    () =>
      onAnswer((id, spaceId, now) => {
        if (now.is === "refused" && !followed.has(id)) void refused(spaceId)
      }),
    []
  )
  return null
}
