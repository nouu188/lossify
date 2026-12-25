export type Facing = "environment" | "user"
/** Why there is no finder. */
export type NoCamera = "blocked" | "none" | "busy"

export interface Camera {
  isFront: boolean
  stop: () => void
}

const REASONS: Record<string, NoCamera> = {
  NotAllowedError: "blocked",
  SecurityError: "blocked",
  NotFoundError: "none",
  OverconstrainedError: "none",
  NotReadableError: "busy",
  AbortError: "busy",
}

const LONG = { ideal: 1440 }
const SHORT = { ideal: 1080 }
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Shows the camera in `video`. The first time the browser asks for permission. */
export async function openCamera(
  video: HTMLVideoElement,
  facing: Facing
): Promise<Camera | { failed: NoCamera }> {
  let stream: MediaStream | undefined
  const stop = () => {
    stream?.getTracks().forEach((track) => track.stop())
    // Another one may be on its way into the same place.
    if (video.srcObject === stream) video.srcObject = null
  }
  // Missing without HTTPS, and in some browsers inside other apps.
  if (!(navigator.mediaDevices as MediaDevices | undefined)?.getUserMedia)
    return { failed: "none" }
  try {
    // 4:3 is the whole sensor of a phone. 16:9 would cut away what stands at the edge of a stage.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facing }, width: LONG, height: SHORT },
    })
    video.srcObject = stream
    await video.play()
    if (!video.videoWidth)
      await new Promise((resolve) =>
        video.addEventListener("resize", resolve, { once: true })
      )
    const [track] = stream.getVideoTracks()
    // A square: the browser has cut an upright camera to fit a lying wish. Ask again the other way.
    if (Math.abs(video.videoWidth / video.videoHeight - 1) < 0.1) {
      await track
        .applyConstraints({ width: SHORT, height: LONG })
        .catch(() => undefined)
      for (let i = 0; i < 20 && video.videoWidth === video.videoHeight; i++)
        await pause(25)
    }
    return { isFront: track.getSettings().facingMode === "user", stop }
  } catch (error) {
    stop()
    return { failed: REASONS[(error as Error).name] ?? "busy" }
  }
}
