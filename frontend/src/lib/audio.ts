let context: AudioContext | undefined
let users = 0
let resting = 0

/** Longer than a last note rings, and than the pause while somebody taps a new tempo. */
const REST_MS = 4000

/** Safari only. An iPhone with its ring switch off mutes web audio, unless the page says that sound is the point. */
function claimSpeaker(type: "playback" | "auto") {
  const session = (navigator as { audioSession?: { type: string } })
    .audioSession
  if (session) session.type = type
}

/**
 * The one audio output of the page. Call it from a tap or a key press: browsers keep it silent otherwise.
 * Every call needs a `releaseAudio` once its sound is over, also when it was refused.
 */
export async function audioOutput(): Promise<AudioContext> {
  users++
  window.clearTimeout(resting)
  context ??= new AudioContext()
  claimSpeaker("playback")
  if (context.state !== "running") await context.resume()
  return context
}

/** An open output costs battery, also in silence, and may keep the music of other apps away. */
export function releaseAudio() {
  users--
  if (users > 0) return
  window.clearTimeout(resting)
  resting = window.setTimeout(() => {
    void context?.suspend()
    claimSpeaker("auto")
  }, REST_MS)
}
