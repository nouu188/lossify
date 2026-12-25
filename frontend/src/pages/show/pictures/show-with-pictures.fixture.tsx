import { act, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import {
  createMemoryRouter,
  Outlet,
  RouterProvider,
  type RouteObject,
} from "react-router-dom"
import { vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import type {
  BackstageDto,
  FolderViewDto,
  DecidePictureInput,
  EditSortInput,
  HidePictureInput,
  PictureAlbumDto,
  PictureSortDto,
  ProblemDto,
  SongDto,
  SortedPictureDto,
  SortNamesDto,
  SpaceDto,
  StartSortInput,
} from "@/contracts/api"
import { onlineChanged } from "@/features/app-state/app-state-slice"
import { useHasWaited } from "@/features/backstage/use-has-waited"
import WaitingSender from "@/features/backstage/waiting-sender"
import {
  PictureDockContext,
  useDockState,
} from "@/features/pictures/dock-context"
import { PictureDock } from "@/features/pictures/picture-dock"
import { aShow, NOW } from "@/lib/overview.fixture"
import PicturesPage from "@/pages/show/pictures/pictures-page"
import { aPicture, noBackstage } from "@/pages/show/pictures/backstage.fixture"
import { anAlbum, aSort, files } from "@/pages/show/pictures/pictures.fixture"
import { json, stubApi } from "@/test/api"

// jsdom scrolls nothing.
Element.prototype.scrollTo ??= () => {}

export interface Show {
  albums?: PictureAlbumDto[]
  /** What the people of the show took themselves. Missing: nothing, and nobody may add any. */
  backstage?: Partial<BackstageDto>
  canManage?: boolean
  listsFolders?: boolean
  /** What Google has in a folder. An error: the status of the answer. */
  folders?: Record<string, FolderViewDto | number | Promise<FolderViewDto>>
  /** How wide the window is, in rem. */
  width?: number
  isPhone?: boolean
  daysLeft?: number
  /** Of the answer with the albums. */
  listStatus?: number
  /** Behind /app/shows/s/ */
  at?: string
  songs?: SongDto[]
  /** The pictures are sorted together. */
  sort?: PictureSortDto | null
  /** Those that somebody has looked at. */
  sorted?: SortedPictureDto[]
  names?: SortNamesDto["names"]
  pages?: RouteObject[]
  /** Pictures that nobody can see: the ends of their ids. */
  lost?: (number | string)[]
  /** Square and album are far below the view. */
  isFar?: (element: Element) => boolean
}

const observers = new Set<{
  listener: IntersectionObserverCallback
  watched: Set<Element>
}>()
let far: (element: Element) => boolean = () => false
/** The page is scrolled: what is near the view is told anew. */
export const scrollTo = (isFar: (element: Element) => boolean) =>
  act(() => {
    far = isFar
    for (const { listener, watched } of observers)
      listener(
        [...watched].map(
          (target) =>
            ({
              target,
              isIntersecting: !isFar(target),
            }) as IntersectionObserverEntry
        ),
        null as never
      )
  })

/** The size of the window. jsdom answers no media query itself. */
function stubWindow(width: number, isPhone: boolean) {
  const REM = /\(width (>=|<) ([\d.]+)rem\)/
  vi.stubGlobal("matchMedia", (media: string) => {
    const [, sign, rem] = REM.exec(media) ?? []
    return {
      media,
      matches:
        media === "(pointer: coarse)"
          ? isPhone
          : media.includes("height")
            ? false
            : sign === ">="
              ? width >= Number(rem)
              : sign === "<" && width < Number(rem),
      addEventListener() {},
      removeEventListener() {},
    }
  })
}

/** Opens the tab "Pictures" of Tình Ca for one of its people. Undone by `closeShow`. */
export function openShow({
  albums = [anAlbum()],
  backstage = {},
  canManage = true,
  listsFolders = false,
  folders = {},
  width = 90,
  isPhone = false,
  daysLeft = 20,
  listStatus = 200,
  at = "pictures",
  songs = [],
  sort = null,
  sorted = [],
  names = null,
  pages = [],
  lost = [],
  isFar = () => false,
}: Show = {}) {
  // Only these: jsdom makes its frames with one interval, and the store tells its news in the next frame. An interval
  // that goes with the faked clock would leave all later tests without either.
  vi.useFakeTimers({
    now: NOW,
    shouldAdvanceTime: true,
    toFake: ["Date", "setTimeout", "clearTimeout"],
  })
  store.dispatch(api.util.resetApiState())
  sessionStorage.clear()
  far = isFar
  stubWindow(width, isPhone)
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      me = { listener: vi.fn() as never, watched: new Set<Element>() }
      constructor(listener: IntersectionObserverCallback) {
        this.me.listener = listener as never
        observers.add(this.me)
      }
      observe(target: Element) {
        this.me.watched.add(target)
        const { listener } = this.me as {
          listener: IntersectionObserverCallback
        }
        queueMicrotask(() =>
          act(() =>
            listener(
              [{ target, isIntersecting: !far(target) } as never],
              null as never
            )
          )
        )
      }
      unobserve(target: Element) {
        this.me.watched.delete(target)
      }
      disconnect() {
        observers.delete(this.me)
      }
    }
  )
  const isLost = (address: string) =>
    lost.some((end) => address.includes(`-${end}=`))
  const looked: string[] = []
  // Loaded by code and not by the page: the box looks for itself, the dock looks ahead.
  vi.stubGlobal(
    "Image",
    class {
      onload?: () => void
      onerror?: () => void
      set src(address: string) {
        looked.push(address)
        queueMicrotask(() =>
          isLost(address) ? this.onerror?.() : this.onload?.()
        )
      }
    }
  )

  const now = {
    albums,
    backstage: {
      ...noBackstage,
      endsAt: new Date(NOW + (daysLeft + 30) * 86_400_000).toISOString(),
      ...backstage,
    } as BackstageDto,
    listsFolders,
    space: {
      ...aShow(daysLeft).space,
      id: "s",
      workspaceId: "w",
      name: "Tình Ca",
      canManage,
      myRole: canManage ? "admin" : "member",
      lineup: [],
    } as SpaceDto,
    /** The next request that changes something is answered with this. */
    refusal: null as
      | (Pick<Partial<ProblemDto>, "reason" | "values"> & {
          status: number
          code: string
        })
      | null,
    /** What comes out of the next links. Single pictures for an album that is there go into it. */
    adds: [anAlbum({ id: "new", name: "", files: files(91, 92) })],
    showStatus: 200,
    listStatus,
    sort,
    sorted,
    hidden: new Set<string>(),
  }
  const isShown = ({ driveId }: { driveId: string }) => !now.hidden.has(driveId)
  let removed: PictureAlbumDto[] | null = null
  const changed = (after: PictureAlbumDto[], ids: string[]) => {
    removed = now.albums
    now.albums = after
    return json({
      undoId: `undo-${ids.join()}`,
      albums: after.filter(({ id }) => ids.includes(id)),
    })
  }
  const answerSort = async (request: Request): Promise<Response> => {
    const { pathname, searchParams } = new URL(request.url)
    if (pathname.endsWith("/decide")) {
      const { driveId, answer } = (await request
        .clone()
        .json()) as DecidePictureInput
      now.sorted = now.sorted.map((one) =>
        one.driveId === driveId ? { ...one, answer } : one
      )
      return new Response(null, { status: 204 })
    }
    if (pathname.endsWith("/names")) return json({ names })
    if (pathname.endsWith("/pictures")) {
      const only = searchParams.get("only")
      return json({
        pictures: now.sorted.filter(
          (one) =>
            isShown(one) &&
            (only === "skipped"
              ? one.answer === "skip"
              : only === "best"
                ? one.answer === "best"
                : one.answer !== "skip")
        ),
      })
    }
    if (request.method === "DELETE") {
      now.sort = null
      return new Response(null, { status: 204 })
    }
    if (request.method === "POST") {
      if (now.sort)
        return json(
          { status: 409, code: "conflict", reason: "sort/exists", title: "x" },
          409
        )
      const { albumId, ...body } = (await request
        .clone()
        .json()) as StartSortInput
      now.sort = aSort({ albumIds: [albumId], ...body })
    }
    if (request.method === "PATCH" && now.sort) {
      const { addAlbumId, dropAlbumId, isStopped, more, ...body } =
        (await request.clone().json()) as EditSortInput
      const { albumIds, state } = now.sort
      now.sort = {
        ...now.sort,
        ...body,
        state: isStopped
          ? "stopped"
          : more || isStopped === false
            ? "open"
            : state,
        albumIds: [...albumIds, addAlbumId ?? ""].filter(
          (id) => id && id !== dropAlbumId
        ),
      }
    }
    return json({ sort: now.sort })
  }
  const requests = stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    const [, albumId, what] =
      /\/pictures(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(pathname) ?? []
    if (pathname === "/api/me")
      return json({
        user: { id: "u", name: "Me", email: "me@x.org", avatarUrl: null },
        memberships: [
          {
            memberId: "me",
            workspaceId: "w",
            workspaceName: "Lossless",
            role: "member",
            timezone: "Asia/Ho_Chi_Minh",
            capabilities: [],
            parts: [],
          },
        ],
      })
    if (pathname === "/api/spaces/s")
      return now.showStatus === 200
        ? json(now.space)
        : json(
            { status: now.showStatus, code: "x", title: "x" },
            now.showStatus
          )
    if (pathname.endsWith("/members"))
      return json(
        ["Tam Lê", "Minh An", "Chu Lê Đức Anh"].map((name, i) => ({
          memberId: name,
          name,
          role: i === 1 ? "member" : "admin",
          capabilities: [],
        }))
      )
    if (pathname.endsWith("/songs")) return json(songs)
    if (pathname.endsWith("/backstage")) return json(now.backstage)
    if (pathname.endsWith("/rehearsals")) return json([])
    if (request.method !== "GET" && now.refusal)
      return json({ ...now.refusal, title: "x" }, now.refusal.status)
    if (pathname.includes("/pictures/sort")) return answerSort(request)
    if (albumId === "hide") {
      const { driveId, isHidden } = (await request
        .clone()
        .json()) as HidePictureInput
      if (isHidden) now.hidden.add(driveId)
      else now.hidden.delete(driveId)
      return new Response(null, { status: 204 })
    }
    if (request.method === "PUT") {
      const id = pathname.split("/").at(-1)!
      const { pictures } = now.backstage
      now.backstage = {
        ...now.backstage,
        pictures: [...pictures, aPicture(id, 0, { by: "me" })],
      }
      return json({ isThere: true })
    }
    if (what === "files") {
      const view = await folders[albumId]
      return typeof view === "object"
        ? json(
            view.show === "pictures"
              ? { ...view, files: view.files.filter(isShown) }
              : view
          )
        : json({ status: view, code: "x", title: "x" }, view ?? 404)
    }
    if (albumId === "undo") {
      now.albums = removed ?? []
      return new Response(null, { status: 204 })
    }
    if (what === "remove") {
      const { driveId } = (await request.json()) as { driveId: string }
      return changed(
        now.albums
          .map((album) =>
            album.id === albumId
              ? {
                  ...album,
                  files: album.files.filter((one) => one.driveId !== driveId),
                }
              : album
          )
          .filter(({ folder, files }) => folder !== null || files.length > 0),
        [albumId]
      )
    }
    if (request.method === "DELETE")
      return changed(
        now.albums.filter(({ id }) => id !== albumId),
        [albumId]
      )
    if (request.method === "PATCH") {
      const { name } = (await request.json()) as { name: string }
      now.albums = now.albums.map((album) =>
        album.id === albumId ? { ...album, name } : album
      )
      return json(now.albums.find(({ id }) => id === albumId))
    }
    if (request.method === "POST") {
      const body = (await request.clone().json()) as {
        albumId?: string
      }
      if (body.albumId)
        return changed(
          now.albums.map((album) =>
            album.id === body.albumId
              ? { ...album, files: [...album.files, ...files(91, 92)] }
              : album
          ),
          [body.albumId]
        )
      return changed(
        [...now.adds, ...now.albums],
        now.adds.map(({ id }) => id)
      )
    }
    return now.listStatus === 200
      ? json({
          albums: now.albums.map((album) => ({
            ...album,
            files: album.files.filter(isShown),
          })),
          listsFolders: now.listsFolders,
        })
      : json({ status: now.listStatus, code: "x", title: "x" }, now.listStatus)
  })

  /** What of AppLayout the pictures live with. */
  function Layout() {
    const dock = useDockState()
    const hasWaited = useHasWaited()
    return (
      <PictureDockContext value={dock}>
        <main id="main" tabIndex={-1}>
          <Outlet />
        </main>
        {dock.docked && <PictureDock isFocus={false} isHidden={false} />}
        {hasWaited && <WaitingSender />}
      </PictureDockContext>
    )
  }
  const router = createMemoryRouter(
    [
      {
        element: <Layout />,
        children: [
          { path: "/app/shows/:spaceId/pictures", element: <PicturesPage /> },
          ...pages,
          { path: "/app/shows/:spaceId/people", element: <p>People</p> },
          { path: "*", element: <p>Elsewhere</p> },
        ],
      },
    ],
    { initialEntries: [`/app/shows/s/${at}`] }
  )
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster />
    </Provider>
  )
  return {
    router,
    requests,
    /** What the server has. */
    now,
    /** Addresses of pictures that were loaded without being on the page. */
    looked,
    isLost,
    refresh: () =>
      act(() => {
        store.dispatch(
          api.util.invalidateTags([
            { type: "Pictures", id: "s" },
            { type: "PictureSort", id: "s" },
            { type: "Backstage", id: "s" },
            { type: "Space", id: "s" },
          ] as never)
        )
      }),
  }
}

export function closeShow() {
  observers.clear()
  act(() => {
    store.dispatch(onlineChanged(true))
  })
  vi.useRealTimers()
  vi.unstubAllGlobals()
}

const frame = () =>
  new Promise<void>((done) => requestAnimationFrame(() => done()))
const isAsking = () => {
  const { queries, mutations } = store.getState().api
  return [...Object.values(queries), ...Object.values(mutations)].some(
    (one) => one?.status === "pending"
  )
}
/** So much time goes by, and what was asked for meanwhile is answered and drawn. */
export const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
    // An answer that a test holds back is not waited for.
    for (let left = 20; left > 0 && isAsking(); left--) await frame()
    await frame()
    await frame()
  })

export const squares = () => [
  ...document.querySelectorAll<HTMLButtonElement>("button[data-docks]"),
]
export const sharp = () =>
  document.querySelector<HTMLImageElement>('aside img[src$="=w1600"]')
export const asked = () =>
  squares().filter((square) => square.querySelector("img") !== null)

/** The pictures on the page arrive, or cannot be seen. */
export async function load({
  isLost,
}: Pick<ReturnType<typeof openShow>, "isLost">) {
  await wait(200)
  for (const img of document.querySelectorAll<HTMLImageElement>(
    "button[data-docks] img"
  ))
    if (isLost(img.src)) fireEvent.error(img)
    else fireEvent.load(img)
}
export const button = (name: string | RegExp) =>
  screen.getByRole("button", { name })
export const dock = () => screen.queryByRole("complementary")
