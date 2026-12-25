import { inAppBrowser } from "@/lib/in-app-browser"

/**
 * What "Chụp ảnh" does on this device.
 * `finder`: a page of ours with the camera in it.
 * `phone`: the camera of the phone, then our page. An iPhone asks for permission again and again when Lossify is opened
 * from the home screen, and its own camera needs none.
 * `files`: a computer. Nobody holds it up to a stage.
 * `none`: our page, which says why there is no finder. The browser inside Zalo or Messenger gives no camera.
 */
export type CameraWay = "finder" | "phone" | "files" | "none"

export function cameraWay(device: {
  ua: string
  touchPoints: number
  isMouse: boolean
}): CameraWay {
  const { ua, touchPoints, isMouse } = device
  // An iPad says that it is a Mac.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1))
    return "phone"
  if (isMouse) return "files"
  return inAppBrowser(ua) ? "none" : "finder"
}

export const cameraWayHere = () =>
  cameraWay({
    ua: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    isMouse: window.matchMedia("(pointer: fine)").matches,
  })
