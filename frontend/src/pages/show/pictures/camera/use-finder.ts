import { useEffect, useState, type RefObject } from "react"

import {
  openCamera,
  type Camera,
  type Facing,
  type NoCamera,
} from "@/features/backstage/camera"

type Finder = { is: "opening" | NoCamera } | { is: "open"; isFront: boolean }

const isShown = () => document.visibilityState === "visible"

/** The camera in `video`, as long as it is wanted and the page is in front. */
export function useFinder(
  video: RefObject<HTMLVideoElement | null>,
  { isWanted, facing }: { isWanted: boolean; facing: Facing }
): Finder {
  const [finder, setFinder] = useState<Finder>({ is: "opening" })
  const [isInFront, setInFront] = useState(isShown)
  useEffect(() => {
    const look = () => setInFront(isShown())
    document.addEventListener("visibilitychange", look)
    return () => document.removeEventListener("visibilitychange", look)
  }, [])

  const isOn = isWanted && isInFront
  useEffect(() => {
    if (!isOn || !video.current) return
    let camera: Camera | null = null
    let isOver = false
    void openCamera(video.current, facing).then((found) => {
      if ("failed" in found) {
        if (!isOver) setFinder({ is: found.failed })
      } else if (isOver) found.stop()
      else {
        camera = found
        setFinder({ is: "open", isFront: found.isFront })
      }
    })
    return () => {
      isOver = true
      camera?.stop()
      setFinder({ is: "opening" })
    }
  }, [isOn, facing, video])
  return finder
}
