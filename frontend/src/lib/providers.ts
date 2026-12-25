import type { Recording } from "@/contracts/links"

interface Provider {
  name: string
  /** Address of the provider's own player, already playing where it allows that. */
  embed: (recording: Recording) => string
  /** Shape of that player. */
  frame: string
}

export const PROVIDERS: Record<Recording["provider"], Provider> = {
  youtube: {
    name: "YouTube",
    embed: ({ ref, startSec }) =>
      `https://www.youtube.com/embed/${ref}?autoplay=1&rel=0&playsinline=1&start=${startSec}`,
    frame: "aspect-video",
  },
  spotify: {
    name: "Spotify",
    embed: ({ ref }) => `https://open.spotify.com/embed/track/${ref}`,
    frame: "h-38",
  },
  soundcloud: {
    name: "SoundCloud",
    embed: ({ ref }) =>
      `https://w.soundcloud.com/player/?${new URLSearchParams({ url: ref, auto_play: "true" })}`,
    frame: "h-42",
  },
}

export const youTubeSearch = (words: string) =>
  `https://www.youtube.com/results?${new URLSearchParams({ search_query: words })}`
