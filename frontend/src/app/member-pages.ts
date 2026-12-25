/** What members open on their phones. Loaded ahead of time, so these also open in a hall without signal. */
export const memberPages = {
  home: () => import("@/pages/home/home-page"),
  shows: () => import("@/pages/shows/shows-page"),
  show: () => import("@/pages/show/show-layout"),
  lineup: () => import("@/pages/show/lineup/lineup-page"),
  gear: () => import("@/pages/show/gear/gear-page"),
  ideas: () => import("@/pages/show/ideas/ideas-page"),
  rehearsals: () => import("@/pages/show/rehearsals/rehearsals-page"),
  people: () => import("@/pages/show/people/people-page"),
  pictures: () => import("@/pages/show/pictures/pictures-page"),
  sort: () => import("@/pages/show/pictures/sort/sort-page"),
  camera: () => import("@/pages/show/pictures/camera/camera-page"),
  song: () => import("@/pages/song/song-page"),
  stage: () => import("@/pages/show/stage/stage-page"),
  me: () => import("@/pages/me/me-page"),
}
