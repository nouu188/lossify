/** The few parts of YouTube's IFrame API this app uses. https://developers.google.com/youtube/iframe_api_reference */
export interface YouTubePlayer {
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  setPlaybackRate(rate: number): void
  getAvailablePlaybackRates(): number[]
  getCurrentTime(): number
  getDuration(): number
  destroy(): void
}

interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      host: string
      videoId: string
      width: string
      height: string
      playerVars: Record<string, string | number>
      events: {
        onReady: (event: { target: YouTubePlayer }) => void
        onStateChange: (event: { data: number }) => void
        onError: (event: { data: number }) => void
      }
    }
  ) => YouTubePlayer
}

declare global {
  interface Window {
    YT?: YouTubeApi
    onYouTubeIframeAPIReady?: () => void
  }
}

export const YOUTUBE_STATE = { ended: 0, playing: 1, buffering: 3 }

const GIVE_UP_MS = 10_000

let loading: Promise<YouTubeApi> | undefined

/** Loads the player code once, and only when someone presses play: nothing reaches YouTube before that. */
export function loadYouTubeApi(): Promise<YouTubeApi> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script")
    const giveUp = () => {
      loading = undefined
      // The first script asks for a second one only while this is empty, so another try needs a clean start.
      window.YT = undefined
      script.remove()
      reject(new Error("YouTube didn't load"))
    }
    const timer = window.setTimeout(giveUp, GIVE_UP_MS)
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer)
      if (window.YT) resolve(window.YT)
      else giveUp()
    }
    script.src = "https://www.youtube.com/iframe_api"
    script.onerror = () => {
      window.clearTimeout(timer)
      giveUp()
    }
    document.head.append(script)
  })
  return loading
}

/** Why it does not play. In words a singer can act on: `t.practice.problems`. */
export type PlayerProblem = "removed" | "onlyThere" | "failed" | "unreachable"

/** The error codes are from the reference. */
export function youTubeProblem(code: number): PlayerProblem {
  if (code === 100) return "removed"
  return code === 101 || code === 150 ? "onlyThere" : "failed"
}
