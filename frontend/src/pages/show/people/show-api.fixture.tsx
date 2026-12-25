import { render } from "@testing-library/react"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type {
  ListedMemberDto,
  MembershipDto,
  SongDto,
  SpaceDto,
  SpaceMemberDto,
} from "@/contracts/api"
import type { ProblemReason } from "@/contracts/problems"
import { json, stubApi } from "@/test/api"

export const aPerson = (
  name: string,
  capabilities: string[] = ["Vocals"],
  more: Partial<SpaceMemberDto> = {}
): SpaceMemberDto => ({
  memberId: name.toLowerCase(),
  name,
  avatarUrl: null,
  capabilities,
  partsBy: null,
  partsOpen: false,
  role: "member",
  isInvited: false,
  ...more,
})

export const aClubMember = (
  name: string,
  more: Partial<ListedMemberDto> = {}
): ListedMemberDto => ({
  id: name.toLowerCase(),
  name,
  email: null,
  avatarUrl: null,
  role: "member",
  capabilities: ["Vocals"],
  status: "active",
  invitedById: null,
  invitedByName: null,
  joinedAt: "2026-01-01T00:00:00.000Z",
  showIds: [],
  ...more,
})

export const aShow = (changes: Partial<SpaceDto> = {}): SpaceDto => ({
  id: "s",
  workspaceId: "w",
  name: "Tình Ca",
  description: "",
  eventAt: "2027-01-13T12:30:00.000Z",
  venue: "",
  cover: { ink: "jade", motif: "moon" },
  version: 1,
  memberCount: 3,
  lineupCount: 1,
  ideaCount: 0,
  myRole: "admin",
  canManage: true,
  mySongCount: 0,
  lineupSeconds: 240,
  lineupEstimated: false,
  lineup: [{ id: "main", name: "Main", songIds: ["song"] }],
  ...changes,
})

const refused = (reason: ProblemReason) =>
  json({ status: 404, code: "not-found", title: "Not found", reason }, 404)

/** What the server knows. A test may change it at any time. */
export interface World {
  people: SpaceMemberDto[]
  songs: SongDto[]
  club: ListedMemberDto[]
  /** The club's other shows, and who is in them. */
  shows: SpaceDto[]
  peopleOf: Record<string, SpaceMemberDto[]>
  /** Rehearsals ahead that everybody here is called to. */
  rehearsals: number
  /** What everybody here is down to bring. */
  gear: string[]
  /** Backstage pictures of the person that others can see. */
  pictures: number
  /** What Undo says, instead of bringing somebody back. */
  restoreFails: boolean
  /** What everything about one person of the show is refused with. */
  refuses: ProblemReason | null
  /** Who has a part or an answer by now, so that adding them is not taken back. */
  busy: string[]
  me: Partial<MembershipDto>
  invite: string | null
}

/** A server with the show `aShow()` in it. It remembers what is sent to it. */
export function openShow(changes: Partial<World>, children: ReactNode) {
  const world: World = {
    people: [],
    songs: [],
    club: [],
    shows: [],
    peopleOf: {},
    rehearsals: 0,
    gear: [],
    pictures: 0,
    restoreFails: false,
    refuses: null,
    busy: [],
    me: {},
    invite: null,
    ...changes,
  }
  const gone = new Map<string, { person: SpaceMemberDto; songs: SongDto[] }>()
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  store.dispatch(api.util.resetApiState())

  const requests = stubApi(async (request) => {
    const { method } = request
    // spaces/:show/:what/:id/:more
    const path = new URL(request.url).pathname.replace("/api/", "")
    const [, show, what, id, more] = path.split("/").map(decodeURIComponent)
    const body = async () => (await request.json()) as Record<string, unknown>
    if (path === "me")
      return json({
        user: { id: "u", name: "Me", email: "me@x.org", avatarUrl: null },
        memberships: [
          {
            memberId: "me",
            workspaceId: "w",
            workspaceName: "Lossless",
            timezone: "Asia/Ho_Chi_Minh",
            role: "member",
            managesShows: true,
            seesMembers: true,
            canInvite: false,
            capabilities: [],
            partsBy: null,
            parts: ["Vocals", "Bass", "Drums"],
            ...world.me,
          },
        ],
        invitations: [],
        joinRequests: [],
        canStartClub: false,
      })
    if (path === "workspaces/w")
      return json({
        id: "w",
        name: "Lossless",
        invite: world.invite && {
          code: world.invite,
          expired: false,
          expiresAt: "2027-01-01T00:00:00.000Z",
        },
      })
    if (path === "workspaces/w/members" && method === "POST") {
      const [email] = (await body()).emails as string[]
      const member = aClubMember(email.split("@")[0], { status: "invited" })
      world.club = [...world.club, member]
      return json({ added: [member], skipped: [] })
    }
    if (path === "workspaces/w/members") return json(world.club)
    if (path === "workspaces/w/spaces") return json(world.shows)
    if (path === "spaces/s/songs") return json(world.songs)
    if (path === "spaces/s/members/take-back") {
      const ids = (await body()).memberIds as string[]
      const takenBackIds = ids.filter((id) => !world.busy.includes(id))
      world.people = world.people.filter(
        (p) => !takenBackIds.includes(p.memberId)
      )
      return json({ takenBackIds })
    }
    if (path === "spaces/s/members" && method === "POST") {
      const ids = (await body()).memberIds as string[]
      const added = ids.map((memberId) =>
        aPerson(world.club.find((m) => m.id === memberId)?.name ?? memberId)
      )
      world.people = [...world.people, ...added]
      return json({ added })
    }
    if (path === "spaces/s/members") return json(world.people)
    if (what === "members" && !id) return json(world.peopleOf[show])
    if (what === "members" && world.refuses) return refused(world.refuses)
    if (more === "impact")
      return json({
        parts: world.songs.flatMap((song) =>
          song.parts
            .filter((part) => part.memberIds.includes(id))
            .map((part) => ({
              songId: song.id,
              songTitle: song.title,
              partName: part.name,
            }))
        ),
        upcomingRehearsals: Array.from(
          { length: world.rehearsals },
          (_, n) => ({
            id: String(n),
            startsAt: "2027-01-01T12:00:00.000Z",
            location: "",
          })
        ),
        gear: world.gear,
        pictures: world.pictures,
      })
    if (more === "restore") {
      const back = gone.get(id)
      if (world.restoreFails || !back) return refused("too-late-to-undo")
      world.people = [...world.people, back.person]
      world.songs = back.songs
      return json({ skippedSongs: 0, skippedRehearsals: 0, skippedThings: 0 })
    }
    if (what === "members" && method === "DELETE") {
      const person = world.people.find((p) => p.memberId === id)
      if (!person) return refused("person/not-here")
      gone.set(id, { person, songs: world.songs })
      world.people = world.people.filter((p) => p.memberId !== id)
      world.songs = world.songs.map((song) => ({
        ...song,
        version: song.version + 1,
        parts: song.parts.map((part) => ({
          ...part,
          memberIds: part.memberIds.filter((m) => m !== id),
        })),
      }))
      return json({ undoId: "undo" })
    }
    if (what === "members" && method === "PATCH") {
      const change = await body()
      world.people = world.people.map((p) =>
        p.memberId === id
          ? { ...p, ...change, partsBy: { memberId: "me", name: "Me" } }
          : p
      )
      return json(world.people.find((p) => p.memberId === id))
    }
    if (what === "songs" && method === "PUT") {
      const song = world.songs.find((s) => s.id === id)
      const next = {
        ...song,
        ...(await body()),
        version: (song?.version ?? 0) + 1,
      } as SongDto
      world.songs = world.songs.map((s) => (s.id === id ? next : s))
      return json(next)
    }
    return json([])
  })
  const page = (content: ReactNode) => (
    <Provider store={store}>
      <MemoryRouter initialEntries={["/app/shows/s/people"]}>
        {content}
      </MemoryRouter>
      <Toaster />
    </Provider>
  )
  const { rerender } = render(page(children))
  /** The page goes and the messages stay, as with the browser's Back. */
  const leave = () => rerender(page(null))
  return { world, requests, leave }
}
