import {
  Camera,
  Download,
  Images,
  Share,
  SwitchCamera,
  Trash2,
  type LucideIcon,
} from "lucide-react"
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useId,
  useReducer,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react"
import { Navigate, useNavigate } from "react-router-dom"

import { api } from "@/app/api/base-api"
import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { BackLink } from "@/components/shared/back-link"
import { InkScope } from "@/components/shared/ink-scope"
import { LiveRegion } from "@/components/states/live-region"
import { PageState } from "@/components/states/page-state"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import type { BackstageDto, SpaceDto } from "@/contracts/api"
import { BACKSTAGE } from "@/contracts/constants"
import { DAY } from "@/contracts/logic"
import { because, inWords } from "@/contracts/problems"
import { albumOf } from "@/features/backstage/album-path"
import type { Facing } from "@/features/backstage/camera"
import { cameraWayHere } from "@/features/backstage/camera-way"
import { letGo, takeBackPrint } from "@/features/backstage/let-go"
import { hasPicked, takePicked } from "@/features/backstage/picked-files"
import { Pile } from "@/features/backstage/pile"
import { followed, onAnswer } from "@/features/backstage/queue"
import { asFile, nameOfFile, takeFiles } from "@/features/backstage/take"
import { useFileChoice } from "@/features/backstage/use-file-choice"
import { useBackstage } from "@/features/backstage/use-backstage"
import { useOverPage, useRun } from "@/features/backstage/use-run"
import { refreshBackstage, useSending } from "@/features/backstage/use-sending"
import { useOverEntry } from "@/features/pictures/over-entry"
import { canShareFiles } from "@/features/pictures/picture-file"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useWaysOut } from "@/hooks/use-way-back"
import { notify } from "@/lib/notify"
import { onceLoaded } from "@/lib/once-loaded"
import { isRefusal } from "@/lib/problem"
import { cn } from "@/lib/utils"
import "@/pages/show/pictures/camera/camera.css"
import {
  closeLine,
  goOnInToast,
  LATE_MS,
  sayUnseen,
} from "@/pages/show/pictures/camera/in-a-toast"
import {
  faceOf,
  printOfFiles,
  printOfVideo,
} from "@/pages/show/pictures/camera/make-print"
import { outcomeWords } from "@/pages/show/pictures/camera/outcome-words"
import {
  again,
  NOTHING,
  taking,
  whatBecame,
  type NoFinder,
  type Print,
} from "@/pages/show/pictures/camera/taking"
import { useFinder } from "@/pages/show/pictures/camera/use-finder"
import { useTexts } from "@/texts"

/** The second half of a double tap on the shutter must not show the picture to everybody. */
const DEAD_MS = 600
/** A longer name of a show would push the keys down. The whole one stands in the heading. */
const NAME_MAX = 40
/** Somebody who looks at one print this long has put the phone away. */
const REST_MS = 60_000

const printFull = onceLoaded(
  () => import("@/pages/show/pictures/camera/print-full")
)
const PrintFull = lazy(() => import("@/pages/show/pictures/camera/print-full"))

/** Takes a picture for a show and shows it to whoever took it. Everybody else sees it only after a press. */
export default function CameraPage() {
  const { spaceId, space, error } = useSpaceRoute()
  // No useRealtime, although the app shell is not mounted here: a new stream drops everything that the pages before have
  // loaded, and without signal nobody could go back to them. The shell catches up when it comes again.
  const { dto } = useBackstage(spaceId)
  if (isRefusal(error))
    return (
      <Frame>
        <main className="m-auto">
          <PageState kind="gone" />
        </main>
      </Frame>
    )
  return (
    <Frame>
      <CameraOf key={spaceId} spaceId={spaceId} space={space} dto={dto} />
    </Frame>
  )
}

/** Dark in either theme: beside a stage a white page is a lamp. */
const Frame = ({ children }: { children: ReactNode }) => (
  <div
    data-slot="camera"
    className="dark fixed inset-0 grid overflow-x-hidden overflow-y-auto bg-background text-foreground"
  >
    {children}
  </div>
)

function CameraOf({
  spaceId,
  space,
  dto,
}: {
  spaceId: string
  /** The finder does not wait for it. */
  space: SpaceDto | undefined
  dto: BackstageDto | undefined
}) {
  const t = useTexts("pictures")
  const words = t.camera
  const format = useFormat()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const userId = useSession().me?.user.id
  const ways = useWaysOut(spaceId)
  const way = ways.cameFrom ?? ways.pictures
  useSending(userId)

  const [{ print, last, hasNoRoom }, step] = useReducer(taking, NOTHING)
  /** Files are being made small. */
  const [isMaking, setMaking] = useState(() => hasPicked(spaceId))
  const [unusable, setUnusable] = useState(0)
  /** What went from this page, for the little pile. */
  const [sent, setSent] = useState<string[]>([])
  const lineId = useId()
  /** The place for the box of the stage stays, or the finder would jump after that picture. */
  const [hasBox, setHasBox] = useState(false)
  if (dto?.wantsStage && !hasBox) setHasBox(true)

  const now = useNow()
  /** Why nobody but admins can add any now: it can change while the page is open. */
  const closed =
    dto?.mayAdd === false
      ? inWords(
          t.problems,
          because(
            Date.parse(space?.eventAt ?? "") + BACKSTAGE.addDays * DAY < now
              ? "backstage/over"
              : "backstage/only-admins"
          )
        )
      : null

  const device = cameraWayHere()
  /** An iPhone and a computer come with their pictures, and go again with the decision. */
  const isVisit = device === "phone" || device === "files"
  const [facing, setFacing] = useState<Facing>("environment")
  const isResting = useResting(print)
  const video = useRef<HTMLVideoElement>(null)
  /** Its width by its height. It stays while the camera is closed, or the page would move. */
  const [seen, setSeen] = useState(3 / 4)
  const finder = useFinder(video, {
    isWanted: device === "finder" && !isMaking && !isResting && !closed,
    facing,
  })
  const none: NoFinder | null =
    device === "files"
      ? "file"
      : device !== "finder"
        ? "none"
        : finder.is === "open" || finder.is === "opening"
          ? null
          : finder.is
  const isAsking = useDelayedPending(
    !none && !closed && !print && !isMaking && finder.is === "opening"
  )
  const showsMaking = useDelayedPending(isMaking)

  const deadUntil = useRef(0)
  /** Takes "Undo" of a picture that was left out away. */
  const closeUndo = useRef<() => void>(undefined)
  const [isBack, setBack] = useState(false)
  const taken = (next: Print, isBack = false) => {
    deadUntil.current = performance.now() + DEAD_MS
    closeLine()
    setUnusable(0)
    setBack(isBack)
    if (next.pictures.length > 1) printFull.loadAhead()
    step({
      type: "taken",
      print: isBack
        ? next
        : {
            ...next,
            isKept: dto?.wantsStage === true && next.pictures.length === 1,
          },
    })
  }
  const shoot = async () => {
    if (finder.is !== "open" || !video.current) return
    taken(await printOfVideo(video.current))
  }
  const makeOf = async (files: File[]) => {
    setMaking(true)
    const made = await printOfFiles(files)
    setMaking(false)
    if ("face" in made) taken(made)
    else setUnusable(made.unusable)
  }
  const { choose, fields } = useFileChoice((files) => void makeOf(files))

  const begin = useEffectEvent(
    (picked: Parameters<Parameters<typeof takePicked>[1]>[0]) => {
      if ("files" in picked) return void makeOf(picked.files)
      setMaking(false)
      if (picked.hasNoRoom) step({ type: "noRoom", print: picked.print })
      else taken(picked.print, true)
    }
  )
  useEffect(() => takePicked(spaceId, (picked) => begin(picked)), [spaceId])

  /** For what goes on when this page is closed. */
  const isHere = useRef(true)
  const leaving = () => ({
    userId: userId ?? "",
    spaceId,
    open: (path: string) => void navigate(path, { state: { from: way.to } }),
    onDone: () => void dispatch(refreshBackstage(spaceId)),
  })
  const undecided = useRef<Print | null>(null)
  useEffect(() => {
    undecided.current = print
  }, [print])
  const leave = useEffectEvent(() => {
    if (undecided.current) sayUnseen(undecided.current, leaving())
    // From here on the pages say it when one is refused.
    for (const { id } of last?.print.pictures ?? []) followed.delete(id)
  })
  useEffect(() => {
    isHere.current = true
    return () => {
      isHere.current = false
      leave()
    }
  }, [])

  // A reload or a closed tab would take the picture with it.
  const isUndecided = print !== null
  useEffect(() => {
    if (!isUndecided) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", ask)
    return () => window.removeEventListener("beforeunload", ask)
  }, [isUndecided])

  const look = useOverPage<true>()
  const face = useRef<HTMLButtonElement>(null)
  const leaveOut = async (id: string) => {
    if (!print) return
    const { pictures, face } = print
    const rest = pictures.filter((one) => one.id !== id)
    step({
      type: "pictures",
      pictures: rest,
      face: rest[0] === pictures[0] ? face : await faceOf(rest[0]),
    })
    closeUndo.current = notify.undo(t.backstage.dropped, () =>
      step({ type: "pictures", pictures, face })
    )
  }

  const decide = (wasDropped: boolean) => {
    if (!print || !userId) return
    if (!wasDropped && performance.now() < deadUntil.current) return
    closeUndo.current?.()
    undecided.current = null
    step({ type: wasDropped ? "drop" : "send" })
    if (isVisit) {
      goOnInToast(print, wasDropped, leaving())
      return way.leave()
    }
    if (wasDropped) return
    setSent((now) => [...now, ...print.pictures.map(({ id }) => id)])
    void letGo(print, { userId, spaceId }).then((left) => {
      if (!isHere.current) dispatch(refreshBackstage(spaceId))
      else if (left) step({ type: "noRoom", print: left })
    })
  }
  const undo = () => {
    if (!last || !userId) return
    if (!last.wasDropped) {
      const ids = last.print.pictures.map(({ id }) => id)
      setSent((now) => now.filter((id) => !ids.includes(id)))
      void takeBackPrint(last.print, { userId, spaceId }).then(() =>
        dispatch(refreshBackstage(spaceId))
      )
    }
    taken(
      again(last, () => crypto.randomUUID()),
      true
    )
  }

  useEffect(
    () =>
      onAnswer((id, _spaceId, now) => {
        step({ type: "became", id, now })
        // Then the page may be out of date: adding can have been turned off.
        if (now.is === "refused")
          dispatch(
            api.util.invalidateTags([{ type: "Backstage", id: spaceId }])
          )
      }),
    [dispatch, spaceId]
  )
  const lastPrint = last && !last.wasDropped ? last.print : null
  useEffect(() => {
    if (!lastPrint) return
    const timer = setTimeout(() => step({ type: "late" }), LATE_MS)
    return () => clearTimeout(timer)
  }, [lastPrint])

  // The key under the thumb is another one now, and the keyboard goes on with it.
  const main = useRef<HTMLButtonElement>(null)
  const hasPrint = print !== null
  const wasPrint = useRef(hasPrint)
  useEffect(() => {
    if (wasPrint.current === hasPrint) return
    wasPrint.current = hasPrint
    main.current?.focus({ preventScroll: true })
  }, [hasPrint])

  const { over } = useOverEntry()
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || over) return
    if (document.activeElement instanceof HTMLInputElement)
      document.activeElement.blur()
    else way.leave()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onEscape(event)
    window.addEventListener("keydown", listen)
    return () => window.removeEventListener("keydown", listen)
  }, [])

  const shares = canShareFiles()
  const takeAlong = async () => {
    if (!print) return
    try {
      const files = await Promise.all(print.pictures.map((one) => one.files))
      await takeFiles(
        files.map(({ picture }, i) =>
          asFile(
            picture,
            nameOfFile(print.pictures[i].takenAt, format.timeZone, i + 1)
          )
        )
      )
    } catch {
      notify.error(
        shares ? t.backstageAlbum.notShared : t.backstageAlbum.notDownloaded
      )
    }
  }

  // Somebody may not add any here, and opened the address all the same.
  if (dto?.mayAdd === false && !print && !last && !isMaking)
    return <Navigate to={albumOf(spaceId)} replace />

  const outcome = last && outcomeWords(t, whatBecame(last))
  const many = print?.pictures.length ?? 0
  const canKeep = dto?.wantsStage === true && many === 1
  const ratio = print ? print.face.width / print.face.height : seen
  const show = space ? shortened(space.name) : null
  /** Whoever sees it: always there while somebody decides. */
  const aboutPrint = ({ hasTooMany, unusable }: Print) => {
    if (closed) return closed
    if (hasNoRoom) return t.backstage.noRoomHere
    return [
      hasTooMany && words.tooMany({ max: BACKSTAGE.perDay }),
      unusable > 0 && words.unusable(unusable),
      words.unseen({ show, n: many }),
    ]
      .filter(Boolean)
      .join(" ")
  }
  const line = () => {
    if (print)
      return (
        <>
          <p id={lineId}>{aboutPrint(print)}</p>
          {canKeep && !closed && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-2 text-left font-semibold">
              <Checkbox
                checked={print.isKept}
                onCheckedChange={(isKept: boolean) =>
                  step({ type: "keep", isKept })
                }
                className="size-5"
              />
              {words.keepIt(format.dayOf(dto.keptUntil))}
            </label>
          )}
        </>
      )
    if (outcome)
      return (
        <p>
          {outcome}{" "}
          <button
            type="button"
            onClick={undo}
            className="-my-3 px-1.5 py-3 font-semibold whitespace-nowrap underline underline-offset-4"
          >
            {t.common.undo}
          </button>
        </p>
      )
    if (unusable > 0) return words.unusable(unusable)
    return closed ? null : words.who({ show })
  }
  const arrived =
    print &&
    (isBack ? words.back : print.isChosen ? words.chose(many) : words.shot)

  const mainKey = "min-h-14 min-w-[min(9.5rem,44vw)] px-[min(1rem,4vw)]"
  return (
    <InkScope ink={space?.cover.ink} className="contents">
      <title>{`${words.title({ show: space?.name ?? null })} · Lossify`}</title>
      <main
        className={cn(
          "cam pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]",
          (hasBox || print?.hasTooMany || print?.unusable) && "cam-says-more"
        )}
        style={{ "--r": ratio } as CSSProperties}
      >
        <h1 className="sr-only">
          {words.title({ show: space?.name ?? null })}
        </h1>
        <div className="cam-top flex min-h-14 items-center justify-between gap-3 px-4">
          <BackLink to={way.to} onClick={way.onClick}>
            {way.name}
          </BackLink>
          <SentPile spaceId={spaceId} ids={sent} />
        </div>

        <div
          className={cn(
            "cam-print rounded-cover px-2 pt-2 text-on-paper transition-colors duration-(--duration-base)",
            print && "bg-paper"
          )}
        >
          {/* Clipped, not hidden: the box then grows with a long sentence in large letters. */}
          <div className="cam-image relative overflow-clip rounded-[2px] bg-muted">
            <video
              ref={video}
              onResize={({ currentTarget: { videoWidth, videoHeight } }) => {
                if (videoWidth) setSeen(videoWidth / videoHeight)
              }}
              playsInline
              muted
              aria-hidden="true"
              className={cn(
                finder.is === "open" && finder.isFront && "-scale-x-100"
              )}
            />
            {print && (
              <Face
                key={print.pictures[0].id}
                face={print.face}
                label={print.isChosen ? words.chosen(1) : words.justShot}
              />
            )}
            {many > 1 && (
              <button
                ref={face}
                type="button"
                onClick={() => printFull.open(() => look.show(true))}
                className="absolute inset-0 grid items-end justify-items-end p-2 -outline-offset-2"
              >
                <span className="rounded-full bg-paper px-3 py-1 text-sm font-semibold">
                  {words.lookAt(many)}
                </span>
              </button>
            )}
            {!print && (closed || none || isAsking || showsMaking) && (
              <p className="cam-says relative grid min-h-full place-content-center p-6 text-center text-pretty text-foreground">
                {closed
                  ? closed
                  : showsMaking
                    ? t.common.loading
                    : none
                      ? none === "file"
                        ? words.file
                        : words[none]
                      : words.asking}
              </p>
            )}
          </div>
          <div className="flex h-11.5 items-center">
            {print && (
              <input
                aria-label={words.note}
                placeholder={words.note}
                maxLength={BACKSTAGE.noteMax}
                enterKeyHint="done"
                autoComplete="off"
                value={print.note}
                onChange={({ target }) =>
                  step({ type: "note", note: target.value })
                }
                onKeyDown={({ key, currentTarget }) => {
                  if (key === "Enter") currentTarget.blur()
                }}
                className="h-11 w-full bg-transparent px-1.5 text-base caret-current outline-offset-[-2px] outline-on-paper placeholder:text-on-paper/75"
              />
            )}
          </div>
        </div>

        <div className="cam-line grid content-center justify-items-center px-5 py-1.5 text-center text-[0.9375rem] leading-snug text-balance">
          {line()}
        </div>

        <div className="cam-keys mx-auto grid min-h-23 w-full max-w-xl items-center justify-items-center gap-2 px-3 pt-1 pb-3">
          {print ? (
            <>
              <Key icon={Trash2} onClick={() => decide(true)}>
                {many > 1 ? words.dropAll(many) : words.drop}
              </Key>
              {closed ? (
                <span />
              ) : (
                <Button
                  ref={main}
                  aria-describedby={lineId}
                  onClick={() => decide(false)}
                  className={cn(mainKey, "h-auto whitespace-normal")}
                >
                  {t.backstage.send}
                </Button>
              )}
              <Key
                icon={shares ? Share : Download}
                onClick={() => void takeAlong()}
              >
                {shares ? words.share : words.download}
              </Key>
            </>
          ) : closed ? null : (
            <>
              {none === "file" ? (
                <span />
              ) : (
                <Key
                  icon={Images}
                  aria-label={words.haveSpoken}
                  onClick={() => choose("files")}
                >
                  {words.have}
                </Key>
              )}
              {none ? (
                <Button
                  ref={main}
                  onClick={() => choose(none === "file" ? "files" : "camera")}
                  className={cn(mainKey, "h-auto whitespace-normal")}
                >
                  {none === "file" ? (
                    <Images data-icon="inline-start" aria-hidden="true" />
                  ) : (
                    <Camera data-icon="inline-start" aria-hidden="true" />
                  )}
                  {none === "file" ? t.backstage.choose : words.open}
                </Button>
              ) : (
                <button
                  ref={main}
                  type="button"
                  aria-label={words.shutter}
                  aria-disabled={finder.is !== "open" || undefined}
                  onClick={() => void shoot()}
                  className="size-[70px] rounded-full border-4 border-background bg-primary ring-3 ring-foreground outline-offset-6 transition-transform duration-(--duration-fast) active:scale-93 aria-disabled:opacity-50"
                />
              )}
              {none ? (
                <span />
              ) : (
                <Key
                  icon={SwitchCamera}
                  onClick={() =>
                    setFacing(facing === "user" ? "environment" : "user")
                  }
                >
                  {words.turn}
                </Key>
              )}
            </>
          )}
        </div>
        {fields}
        <LiveRegion message={arrived ?? outcome ?? ""} />
        {look.shown && print && (
          <Suspense>
            <PrintFull
              print={print}
              onLeaveOut={(id) => void leaveOut(id)}
              onClose={look.leave}
              finalFocus={() => face.current}
            />
          </Suspense>
        )}
      </main>
    </InkScope>
  )
}

function shortened(name: string) {
  const letters = [...name]
  return letters.length > NAME_MAX
    ? `${letters.slice(0, NAME_MAX).join("").trimEnd()}…`
    : name
}

/** A sign with a word under it, at the side of the middle key. */
function Key({
  icon: Icon,
  children,
  ...props
}: ComponentProps<"button"> & { icon: LucideIcon }) {
  return (
    <button
      type="button"
      className="grid min-h-15 min-w-16 content-center justify-items-center gap-1 rounded-xl px-0.5 py-1.5 text-center text-[0.8125rem] leading-tight font-semibold hover:bg-muted"
      {...props}
    >
      <Icon className="size-6" aria-hidden="true" />
      {children}
    </button>
  )
}

/** The drawing itself, so that the picture is there with the press. */
function Face({ face, label }: { face: HTMLCanvasElement; label: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      ref={(place) => place?.replaceChildren(face)}
      className="cam-image absolute inset-0"
    />
  )
}

/** What went from this page, small, at the upper right. A press shows it whole. */
function SentPile({ spaceId, ids }: { spaceId: string; ids: string[] }) {
  const { camera: t } = useTexts("pictures")
  const { pictures } = useBackstage(spaceId)
  const button = useRef<HTMLButtonElement>(null)
  const run = useRun(() => button.current)
  const mine = pictures.filter(({ id }) => ids.includes(id))
  return (
    <>
      {mine.length > 0 && (
        <button
          ref={button}
          type="button"
          aria-label={t.visit(mine.length)}
          onClick={() =>
            run.open({ spaceId, kind: "sent", ids: mine.map(({ id }) => id) })
          }
          className="-mr-1.5 rounded-lg"
        >
          <Pile pictures={mine.map(({ small }) => small)} />
        </button>
      )}
      {run.full}
    </>
  )
}

/** The camera of a phone gets warm. It opens again with the finder. */
function useResting(print: Print | null) {
  const [rested, setRested] = useState<Print["face"] | null>(null)
  const face = print?.face ?? null
  useEffect(() => {
    if (!face) return
    const timer = setTimeout(() => setRested(face), REST_MS)
    return () => clearTimeout(timer)
  }, [face])
  return face !== null && rested === face
}
