import { Trash2 } from "lucide-react"
import { useEffect, useState } from "react"

import { addressOf } from "@/features/backstage/small-picture"
import { IconButton } from "@/features/pictures/icon-button"
import { PictureFull } from "@/features/pictures/picture-full"
import type { Print } from "@/pages/show/pictures/camera/taking"
import { useTexts } from "@/texts"

/** All pictures of a print, one at a time, before anybody else sees them. One that should not go is left out here. */
export default function PrintFull({
  print: { pictures, note },
  onLeaveOut,
  onClose,
  finalFocus,
}: {
  print: Print
  onLeaveOut: (id: string) => void
  onClose: () => void
  finalFocus: () => HTMLElement | null
}) {
  const { camera: t } = useTexts("pictures")
  const [now, setNow] = useState(0)
  const [small, setSmall] = useState<Record<string, string>>({})
  const [sharp, setSharp] = useState<{ id: string; address: string }>()
  // After the last one is left out the one before it comes to its place.
  const at = Math.min(now, pictures.length - 1)
  const shown = pictures[at]

  useEffect(() => {
    let isWanted = true
    const read = async () => {
      const made = pictures.map(async ({ id, files }) => {
        const bytes = await (await files).small.arrayBuffer()
        return [id, await addressOf(bytes)] as const
      })
      const all = Object.fromEntries(await Promise.all(made))
      if (isWanted) setSmall(all)
    }
    void read()
    return () => {
      isWanted = false
    }
  }, [pictures])
  // Only of the one that is looked at: thirty large ones are too much for a phone.
  useEffect(() => {
    let isWanted = true
    const read = async () => {
      const { id, files } = shown
      const address = await addressOf(await (await files).picture.arrayBuffer())
      if (isWanted) setSharp({ id, address })
    }
    void read()
    return () => {
      isWanted = false
    }
  }, [shown])

  if (!pictures.every(({ id }) => small[id])) return null
  return (
    <PictureFull
      items={pictures.map(({ id }) => ({
        id,
        small: small[id],
        sharp: sharp?.id === id ? sharp.address : small[id],
        title: note || t.chosen(pictures.length),
        detail: null,
      }))}
      at={at}
      onAt={setNow}
      onClose={onClose}
      tap="next"
      actions={
        pictures.length > 1 && (
          <IconButton label={t.drop} onClick={() => onLeaveOut(shown.id)}>
            <Trash2 />
          </IconButton>
        )
      }
      finalFocus={finalFocus}
    />
  )
}
