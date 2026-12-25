import { useEffect, useEffectEvent, useRef } from "react"

import type { Media } from "@/pages/song/practice/media"
import {
  loadYouTubeApi,
  YOUTUBE_STATE,
  youTubeProblem,
  type PlayerProblem,
  type YouTubePlayer,
} from "@/pages/song/practice/youtube-api"
import { languageNow, useTexts } from "@/texts"

const GIVE_UP_MS = 20_000
/** Without a connection it fails at once. "Loading" stands there for so long, or a second try would only be a flash. */
const SHORTEST_TRY_MS = 400

/** YouTube's own player, with its own controls and branding untouched. Plays as soon as it is ready. */
export function YouTubeFrame({
  videoId,
  startSec,
  title,
  onReady,
  onPlaying,
  onEnded,
  onProblem,
}: {
  videoId: string
  startSec: number
  title: string
  onReady: (media: Media) => void
  onPlaying: (playing: boolean) => void
  onEnded: () => void
  onProblem: (problem: PlayerProblem) => void
}) {
  const { practice } = useTexts("show")
  const host = useRef<HTMLDivElement>(null)
  const ready = useEffectEvent((player: YouTubePlayer) => {
    player.playVideo()
    onReady({
      play: () => player.playVideo(),
      pause: () => player.pauseVideo(),
      seek: (seconds) => player.seekTo(seconds, true),
      setRate: (rate) => player.setPlaybackRate(rate),
      time: () => player.getCurrentTime(),
      duration: () => player.getDuration(),
      rates: player.getAvailablePlaybackRates(),
    })
  })
  const stateChanged = useEffectEvent((state: number) => {
    // Waiting for more of the video is part of playing it: it goes on by itself.
    onPlaying(
      state === YOUTUBE_STATE.playing || state === YOUTUBE_STATE.buffering
    )
    if (state === YOUTUBE_STATE.ended) onEnded()
  })
  const failed = useEffectEvent(onProblem)
  const start = useEffectEvent(() => startSec)

  useEffect(() => {
    let player: YouTubePlayer | undefined
    let gone = false
    const since = performance.now()
    // The player's page can fail without telling anyone.
    const timer = window.setTimeout(() => failed("unreachable"), GIVE_UP_MS)
    // The API replaces this element with its iframe, so it must not be one React manages.
    const slot = document.createElement("div")
    host.current?.append(slot)
    loadYouTubeApi().then(
      (api) => {
        if (gone) return
        player = new api.Player(slot, {
          // Not youtube-nocookie.com: there, playback started by our own button stalls (seen in Chrome 154).
          host: "https://www.youtube.com",
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            playsinline: 1,
            rel: 0,
            start: Math.floor(start()),
            origin: window.location.origin,
            // Its own buttons. A player that is open keeps its language: another one would stop the music.
            hl: languageNow(),
          },
          events: {
            onReady: (event) => {
              window.clearTimeout(timer)
              ready(event.target)
            },
            onStateChange: (event) => stateChanged(event.data),
            onError: (event) => failed(youTubeProblem(event.data)),
          },
        })
      },
      () => {
        const rest = SHORTEST_TRY_MS - (performance.now() - since)
        setTimeout(() => !gone && failed("unreachable"), rest)
      }
    )
    const element = host.current
    return () => {
      gone = true
      window.clearTimeout(timer)
      player?.destroy()
      element?.replaceChildren()
    }
  }, [videoId])

  return (
    <div
      ref={host}
      role="group"
      aria-label={practice.player({ song: title })}
      className="relative size-full [&>iframe]:size-full"
    />
  )
}
