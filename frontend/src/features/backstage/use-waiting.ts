import { useEffect, useRef, useState } from "react"

import { useSession } from "@/app/session/use-session"
import { hasWaiting, onQueueChange } from "@/features/backstage/here"
import { arrivedAt, heldOf, type Held } from "@/features/backstage/queue"
import { addressOf } from "@/features/backstage/small-picture"

/** A picture of the reader's own that is only on this device. */
export interface Waiting extends Held {
  /** The address of the small one. */
  address: string
  /** The server has it since then, and it does not wait any more. */
  arrivedAt?: number
}

const NONE: Waiting[] = []

/**
 * What the reader has added to this show and the server does not have, oldest first, and what it got while this page is
 * open. undefined: not read yet.
 */
export function useWaiting(spaceId: string | undefined): Waiting[] | undefined {
  const userId = useSession().me?.user.id
  const [waiting, setWaiting] = useState<Waiting[] | undefined>(() =>
    hasWaiting() ? undefined : NONE
  )
  const known = useRef(new Map<string, string>())
  useEffect(() => {
    if (!spaceId || !userId) return
    let round = 0
    const read = async () => {
      const mine = ++round
      const held = hasWaiting()
        ? // Without storage nothing can wait here.
          await heldOf(userId).catch(() => [])
        : []
      const here = held.filter((one) => one.spaceId === spaceId)
      const next = await Promise.all(
        here.map(async (one) => {
          const address =
            known.current.get(one.id) ?? (await addressOf(one.small))
          known.current.set(one.id, address)
          return { ...one, address }
        })
      )
      if (mine !== round) return
      setWaiting((before = NONE) => {
        const arrived = before.flatMap((one) => {
          const at = arrivedAt.get(one.id)
          const isOther =
            one.spaceId !== spaceId || next.some(({ id }) => id === one.id)
          return at === undefined || isOther ? [] : [{ ...one, arrivedAt: at }]
        })
        return arrived.length + next.length > 0 ? [...arrived, ...next] : NONE
      })
    }
    void read()
    const stop = onQueueChange(() => void read())
    return () => {
      round = -1
      stop()
    }
  }, [spaceId, userId])
  return waiting
}
