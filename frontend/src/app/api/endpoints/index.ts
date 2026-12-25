/**
 * Side-effect import: loads every endpoint so the store's api reducer and
 * middleware know all of them before the first request. Only `song-parts` comes with what uses it: it has no
 * question that a page asks.
 */
import "@/app/api/endpoints/auth"
import "@/app/api/endpoints/join"
import "@/app/api/endpoints/join-requests"
import "@/app/api/endpoints/workspace"
import "@/app/api/endpoints/club"
import "@/app/api/endpoints/home"
import "@/app/api/endpoints/backstage"
import "@/app/api/endpoints/spaces"
import "@/app/api/endpoints/songs"
import "@/app/api/endpoints/rehearsals"
import "@/app/api/endpoints/rehearsal-polls"
import "@/app/api/endpoints/gear"
import "@/app/api/endpoints/pictures"
import "@/app/api/endpoints/picture-sort"
import "@/app/api/endpoints/availability"
import "@/app/api/endpoints/ai"
