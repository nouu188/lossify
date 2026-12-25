import { Camera, Images } from "lucide-react"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { cameraOf } from "@/features/backstage/album-path"
import { cameraWayHere } from "@/features/backstage/camera-way"
import { usePicturesToCamera } from "@/features/backstage/use-file-choice"
import { useFocusAgain } from "@/hooks/use-focus-again"
import { useCameFrom } from "@/hooks/use-way-back"
import { useTexts } from "@/texts"

/** "Chụp ảnh". On a computer the same button, at the same place, chooses pictures that are there. */
export function TakeButton({ spaceId }: { spaceId: string }) {
  const { backstage: t } = useTexts()
  const from = useCameFrom()
  // Home has one for each show it is about.
  const { button, onLeave } = useFocusAgain(cameraOf(spaceId))
  const { choose, fields } = usePicturesToCamera(spaceId, onLeave)
  const way = cameraWayHere()
  if (way === "finder" || way === "none")
    return (
      <Button
        ref={button}
        variant="outline"
        nativeButton={false}
        render={<Link to={cameraOf(spaceId)} state={from} onClick={onLeave} />}
      >
        <Camera data-icon="inline-start" aria-hidden="true" />
        {t.take}
      </Button>
    )
  const isPhone = way === "phone"
  return (
    <>
      <Button
        ref={button}
        variant="outline"
        onClick={() => choose(isPhone ? "camera" : "files")}
      >
        {isPhone ? (
          <Camera data-icon="inline-start" aria-hidden="true" />
        ) : (
          <Images data-icon="inline-start" aria-hidden="true" />
        )}
        {isPhone ? t.take : t.choose}
      </Button>
      {fields}
    </>
  )
}
