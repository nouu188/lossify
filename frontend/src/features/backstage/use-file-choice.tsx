import { useRef, type ChangeEvent } from "react"
import { useNavigate } from "react-router-dom"

import { cameraOf } from "@/features/backstage/album-path"
import { pick } from "@/features/backstage/picked-files"
import { useCameFrom } from "@/hooks/use-way-back"

/**
 * Asks for pictures of this device: the camera of the phone, or files that are there. `choose` has to be called straight
 * from the press, and the field has to be on the page: an iPhone forgets one that is not.
 */
export function useFileChoice(onChosen: (files: File[]) => void) {
  const camera = useRef<HTMLInputElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const field = {
    type: "file",
    accept: "image/*",
    hidden: true,
    onChange: ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
      const chosen = [...(currentTarget.files ?? [])]
      // The same one again is a choice too.
      currentTarget.value = ""
      if (chosen.length > 0) onChosen(chosen)
    },
  } as const
  return {
    choose: (from: "camera" | "files") =>
      (from === "camera" ? camera : files).current?.click(),
    fields: (
      <>
        <input ref={camera} {...field} capture="environment" />
        <input ref={files} {...field} multiple />
      </>
    ),
  }
}

/** Pictures of this device for a show: the page of the camera opens with them. `onLeave`: this page goes. */
export function usePicturesToCamera(spaceId: string, onLeave?: () => void) {
  const navigate = useNavigate()
  const from = useCameFrom()
  return useFileChoice((files) => {
    pick(spaceId, { files })
    onLeave?.()
    void navigate(cameraOf(spaceId), { state: from })
  })
}
