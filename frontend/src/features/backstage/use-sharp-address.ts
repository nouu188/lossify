import { useEffect, useState } from "react"

import { addressOf } from "@/features/backstage/small-picture"
import type { BackstagePicture } from "@/features/backstage/use-backstage"

/** The address of the whole picture. One that is only on this device gets it when somebody looks at it. */
export function useSharpAddress(picture: BackstagePicture | undefined) {
  const [made, setMade] = useState<{ id: string; address: string } | null>(null)
  const bytes = picture?.sharp === null ? picture.bytes : undefined
  const id = picture?.id
  useEffect(() => {
    if (!bytes || !id) return
    let isWanted = true
    void addressOf(bytes).then(
      (address) => isWanted && setMade({ id, address })
    )
    return () => {
      isWanted = false
    }
  }, [bytes, id])
  /** For any of a list: the small one stands in until its turn comes. */
  return (one: BackstagePicture) =>
    one.sharp ?? (made?.id === one.id ? made.address : one.small)
}
