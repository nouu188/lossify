import {
  ExternalLink,
  Flag,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  RotateCw,
  X,
} from "lucide-react"
import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react"

import { CoverArt } from "@/components/shared/cover-art"
import { useFirstPrint } from "@/components/shared/use-first-print"
import { RecordingFrame } from "@/components/shared/recording-frame"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { parseRecording } from "@/contracts/links"
import { useDockCovers } from "@/features/pictures/dock-context"
import { formatLength } from "@/lib/duration"
import { PROVIDERS, youTubeSearch } from "@/lib/providers"
import { cn } from "@/lib/utils"
import { OutsideLink } from "@/pages/song/outside-link"
import {
  formatTenths,
  nextLoop,
  nudgeLoop,
  sectionAt,
  sectionsOf,
  type Loop,
} from "@/pages/song/practice/loop"
import { MarkParts } from "@/pages/song/practice/mark-parts"
import type { Media } from "@/pages/song/practice/media"
import { PartChips } from "@/pages/song/practice/part-chips"
import { ProgressSlider } from "@/pages/song/practice/progress-slider"
import { useTransport } from "@/pages/song/practice/use-transport"
import type { PlayerProblem } from "@/pages/song/practice/youtube-api"
import { YouTubeFrame } from "@/pages/song/practice/youtube-frame"
import { TapButton } from "@/pages/song/tap-button"
import { useTexts } from "@/texts"

const BACK_SEC = 10
const KEY_STEP_SEC = 5
const NUDGE_SEC = 0.5
/** Speed and Repeat are equally wide, so Play sits in the middle. */
const SIDE_BUTTON =
  "min-w-0 max-w-21 flex-1 px-0 pointer-coarse:min-h-11 @md:max-w-28"
/** Where letters and arrows have their own meaning. */
const USES_KEYS =
  "input:not([type=range]), select, textarea, [contenteditable], [role=radio], [role=switch], [role=combobox], [role=listbox], [role=option], [role=menu], [role=dialog]"

export interface RecordingControl {
  /** Brings the player into view and plays. */
  play(): void
  stop(): void
  /** Puts the focus on Play and Pause. */
  focus(): void
  /** 1 is the speed of the recording, also while nothing plays. */
  speed(): number
}

/**
 * The song's cover, opened as a practice deck: title on one leaf, the recording on the other, the controls
 * underneath. The recording loads on the first tap; nothing ever lies on top of the player.
 */
export function PracticeDeck({
  ref,
  song,
  members,
  meId,
  heading,
  onAddRecording,
  onPlay,
  onTap,
  tapResult,
}: {
  ref?: Ref<RecordingControl>
  song: SongDto
  /** The people of the show: they share out the marked parts. */
  members: SpaceMemberDto[]
  meId: string | null
  heading: ReactNode
  onAddRecording?: () => void
  /** The recording begins to play: whatever else sounds has to stop. */
  onPlay?: () => void
  /** Somebody taps along, at whatever speed it plays. */
  onTap: (tempo: number) => void
  /** Stands under the button once somebody has. */
  tapResult: ReactNode
}) {
  const { practice } = useTexts("show")
  const print = useFirstPrint(song.cover)
  const recording = parseRecording(song.recordingUrl)
  const isYouTube = recording?.provider === "youtube"
  const [opened, setOpened] = useState(false)
  const [startAt, setStartAt] = useState(recording?.startSec ?? 0)
  const [media, setMedia] = useState<Media | null>(null)
  const [playing, setPlaying] = useState(false)
  const [pausedByScroll, setPausedByScroll] = useState(false)
  const [problem, setProblem] = useState<PlayerProblem | null>(null)
  /** It did not play the last time. */
  const [hasFailed, setHasFailed] = useState(false)
  const [loop, setLoop] = useState<Loop | null>(null)
  const [marking, setMarking] = useState(false)
  const [tapped, setTapped] = useState(false)
  const transport = useTransport(media, playing, loop)
  const screen = useRef<HTMLDivElement>(null)
  const playButton = useRef<HTMLButtonElement>(null)

  const duration = media?.duration() || song.durationSec || 0
  const sections = sectionsOf(song.cues, duration)
  const current = media ? sectionAt(sections, transport.time) : undefined
  const canPractise = isYouTube && !problem
  const loading = isYouTube && opened && !media
  // Who sings what is settled without playing it. A new part needs the spot that is being played.
  const canMark = media !== null || sections.length > 0
  // After a failure they come back with the recording. On a mere try they would push the page down, and go again.
  const hasControls = canPractise && (!hasFailed || media !== null)

  const open = (at = startAt) => {
    onPlay?.()
    setStartAt(at)
    setProblem(null)
    setOpened(true)
  }
  const ready = (player: Media) => {
    player.setRate(transport.rate)
    setMedia(player)
    setHasFailed(false)
  }
  const playingChanged = (on: boolean) => {
    if (on && !playing) onPlay?.()
    setPlaying(on)
    if (on) setPausedByScroll(false)
  }
  const stop = (why: PlayerProblem) => {
    setProblem(why)
    setHasFailed(true)
    setOpened(false)
    setMedia(null)
    setPlaying(false)
    setPausedByScroll(false)
    setLoop(null)
  }
  const toggle = () => {
    if (!media) return open()
    if (playing) media.pause()
    else media.play()
  }
  const jump = (seconds: number) => {
    if (!media) return open(seconds)
    if (
      loop &&
      (seconds < loop.start || (loop.end !== null && seconds >= loop.end))
    )
      setLoop(null)
    transport.seek(seconds)
    media.play()
  }

  const focus = () => playButton.current?.focus({ preventScroll: true })

  useImperativeHandle(ref, () => ({
    play: () => {
      screen.current?.scrollIntoView()
      focus()
      if (!playing) toggle()
    },
    focus,
    // The players of Spotify and SoundCloud do not listen to us: those are closed.
    stop: () => (media ? media.pause() : setOpened(false)),
    speed: () => (playing ? transport.rate : 1),
  }))

  // Practice shortcuts, only while a recording is open and nothing else wants the key.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!media || event.altKey || event.ctrlKey || event.metaKey) return
    const focused = event.target instanceof Element ? event.target : null
    if (focused?.closest(USES_KEYS)) return
    // Space belongs to a focused button or link.
    if (event.key === " " && focused?.closest("a, button")) return
    if (event.key === " ") toggle()
    else if (event.key === "ArrowLeft")
      transport.seek(transport.now() - KEY_STEP_SEC)
    else if (event.key === "ArrowRight")
      transport.seek(transport.now() + KEY_STEP_SEC)
    else if (event.key.toLowerCase() === "r")
      setLoop(nextLoop(loop, transport.now(), sections))
    else return
    event.preventDefault()
  })
  useEffect(() => {
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // YouTube's terms: a video plays only while it can be seen, and nothing may lie on it. The picture dock can.
  const covers = useDockCovers()
  const outOfSight = useEffectEvent(() => {
    media?.pause()
    if (playing) setPausedByScroll(true)
  })
  useEffect(() => {
    if (!media || !screen.current) return
    const observer = new IntersectionObserver(
      ([{ isIntersecting, boundingClientRect: video, rootBounds: free }]) => {
        const isCovered = covers > 0 && free && video.bottom > free.bottom + 1
        if (!isIntersecting || isCovered) outOfSight()
      },
      { rootMargin: `0% 0% ${-covers}px`, threshold: [0.3, 1] }
    )
    observer.observe(screen.current)
    return () => observer.disconnect()
  }, [media, covers])

  return (
    <section
      aria-label={practice.title}
      className="@container overflow-hidden ink-field md:rounded-cover"
    >
      <div className="grid grid-cols-[minmax(0,1fr)] @2xl:grid-cols-[minmax(0,1fr)_minmax(0,min(55%,34rem))]">
        <div className="flex flex-col justify-end p-5 @4xl:p-10">{heading}</div>
        <div
          ref={screen}
          className={cn(
            "relative grid aspect-video w-full bg-[color-mix(in_srgb,var(--ink),black_7%)]",
            // On a turned phone the video leaves room for the controls, but never gets below YouTube's 200 px.
            canPractise && "max-h-[max(50svh,200px)]"
          )}
        >
          {problem || !recording ? (
            <NoRecording
              song={song}
              problem={problem}
              onRetry={() => open()}
              onAddRecording={onAddRecording}
            />
          ) : opened ? (
            isYouTube ? (
              <>
                {loading && (
                  <p
                    role="status"
                    className="absolute inset-0 grid place-items-center"
                  >
                    {practice.loading}
                  </p>
                )}
                <YouTubeFrame
                  key={recording.ref}
                  videoId={recording.ref}
                  startSec={startAt}
                  title={song.title}
                  onReady={ready}
                  onPlaying={playingChanged}
                  onEnded={transport.ended}
                  onProblem={stop}
                />
              </>
            ) : (
              <div className="flex items-center p-4">
                <RecordingFrame recording={recording} title={song.title} />
              </div>
            )
          ) : isYouTube ? (
            // A press on the drawing plays too, but the button for it is below: one is enough.
            <div
              onClick={() => open()}
              className="absolute inset-0 cursor-pointer"
            >
              <CoverArt
                cover={song.cover}
                className={cn("size-full bg-transparent", print)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => open()}
              className="group/play absolute inset-0 focus-visible:-outline-offset-4"
              aria-label={practice.playFrom({
                song: song.title,
                provider: PROVIDERS[recording.provider].name,
              })}
            >
              <CoverArt
                cover={song.cover}
                className={cn("size-full bg-transparent", print)}
              />
              <span
                className={cn(
                  "absolute left-1/2 grid size-18 -translate-1/2 place-items-center rounded-full bg-on-ink text-ink shadow-lg transition-transform duration-(--duration-spring) ease-(--ease-spring) group-hover/play:scale-108 group-active/play:scale-95",
                  // The label of the drawn record.
                  song.cover.motif === "record" ? "top-[54%]" : "top-1/2"
                )}
              >
                <Play className="ml-1 size-8 fill-current" aria-hidden="true" />
              </span>
            </button>
          )}
        </div>
      </div>

      {recording && !isYouTube && (
        <p className="px-5 py-4 text-sm @4xl:px-10">{practice.onlyYouTube}</p>
      )}
      {hasControls && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-5 @4xl:px-10 @4xl:py-6">
          <PartChips
            sections={sections}
            members={members}
            meId={meId}
            current={current}
            onPick={(section) => jump(section.start)}
          />
          <ProgressSlider
            time={transport.time}
            duration={duration}
            sections={sections}
            loop={loop}
            disabled={!media}
            onSeek={(seconds) => transport.seek(seconds)}
          />
          <div className="flex items-center justify-center gap-1 @max-[22rem]:flex-wrap @md:gap-3">
            <SpeedMenu
              rates={media?.rates}
              rate={transport.rate}
              onChange={transport.changeRate}
            />
            <div className="flex min-w-0 items-center justify-center gap-1 @max-[22rem]:order-first @max-[22rem]:w-full @md:gap-3">
              <Button
                variant="ink-ghost"
                size="icon-lg"
                disabled={!media}
                aria-label={practice.back(BACK_SEC)}
                onClick={() => transport.seek(transport.now() - BACK_SEC)}
              >
                <RotateCcw aria-hidden="true" />
              </Button>
              <Button
                ref={playButton}
                variant="ink"
                disabled={loading}
                focusableWhenDisabled
                aria-label={
                  loading
                    ? practice.loadingButton
                    : playing
                      ? practice.pause
                      : practice.play
                }
                onClick={toggle}
                className="size-14 [&_svg]:size-6!"
              >
                {playing ? (
                  <Pause className="fill-current" aria-hidden="true" />
                ) : (
                  <Play className="ml-0.5 fill-current" aria-hidden="true" />
                )}
              </Button>
              <Button
                variant="ink-ghost"
                size="icon-lg"
                disabled={!media}
                aria-label={practice.forward(BACK_SEC)}
                onClick={() => transport.seek(transport.now() + BACK_SEC)}
              >
                <RotateCw aria-hidden="true" />
              </Button>
            </div>
            <Button
              variant={loop ? "ink" : "ink-outline"}
              disabled={!media}
              aria-pressed={loop !== null}
              onClick={() => setLoop(nextLoop(loop, transport.now(), sections))}
              className={SIDE_BUTTON}
            >
              <Repeat className="@max-md:hidden" aria-hidden="true" />
              {loop?.end === null ? practice.toHere : practice.repeat}
            </Button>
          </div>
          {pausedByScroll && !playing && (
            <p role="status" className="text-center text-sm text-pretty">
              {practice.pausedByScroll}
            </p>
          )}
          {loop && (
            <LoopBar
              loop={loop}
              onNudge={(edge, by) =>
                setLoop(nudgeLoop(loop, edge, by, duration))
              }
              onClear={() => setLoop(null)}
            />
          )}
          {marking && canMark ? (
            <MarkParts
              song={song}
              members={members}
              meId={meId}
              now={media ? transport.now : null}
            />
          ) : (
            sections.length === 0 &&
            media && <p className="text-center text-sm">{practice.markWhy}</p>
          )}
          {canMark && (
            <div className="flex flex-wrap justify-center gap-x-2">
              <Button
                variant="ink-ghost"
                size="sm"
                aria-expanded={marking}
                onClick={() => setMarking(!marking)}
                className="h-auto min-h-8 max-w-full whitespace-normal pointer-coarse:min-h-11"
              >
                <Flag data-icon="inline-start" aria-hidden="true" />
                {marking ? practice.marked : practice.mark}
              </Button>
              {media && (
                <TapButton
                  variant="ink-ghost"
                  size="sm"
                  onTempo={(tempo) => {
                    setTapped(true)
                    onTap(tempo)
                  }}
                  className="h-auto min-h-8 max-w-full whitespace-normal"
                />
              )}
            </div>
          )}
          {tapped && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center text-sm">
              {tapResult}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function SpeedMenu({
  rates = [1],
  rate,
  onChange,
}: {
  rates?: number[]
  rate: number
  onChange: (rate: number) => void
}) {
  const { practice } = useTexts("show")
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ink-outline"
            disabled={rates.length < 2}
            aria-label={practice.speedIs(rate * 100)}
            className={SIDE_BUTTON}
          />
        }
      >
        {rate === 1 ? practice.speed : `${rate * 100}%`}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="bottom">
        <DropdownMenuRadioGroup value={rate} onValueChange={onChange}>
          {rates
            .filter((r) => r <= 1.25)
            .map((r) => (
              <DropdownMenuRadioItem key={r} value={r} closeOnClick>
                {r * 100}%
              </DropdownMenuRadioItem>
            ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function LoopBar({
  loop,
  onNudge,
  onClear,
}: {
  loop: Loop
  onNudge: (edge: "start" | "end", by: number) => void
  onClear: () => void
}) {
  const { practice } = useTexts("show")
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm"
    >
      <p className="flex min-w-0 items-center gap-1">
        <span>
          {loop.end === null ? (
            practice.repeatingFrom({
              time: formatLength(loop.start),
              strong: (words) => <strong>{words}</strong>,
            })
          ) : (
            <strong>{practice.repeating({ part: loop.label })}</strong>
          )}
        </span>
        <Button
          variant="ink-ghost"
          size="icon-sm"
          aria-label={practice.stopRepeating}
          onClick={onClear}
        >
          <X aria-hidden="true" />
        </Button>
      </p>
      {loop.end !== null && (
        <div className="flex flex-wrap justify-center gap-x-4">
          <Nudge
            words={practice.start}
            value={loop.start}
            onNudge={(by) => onNudge("start", by)}
          />
          <Nudge
            words={practice.end}
            value={loop.end}
            onNudge={(by) => onNudge("end", by)}
          />
        </div>
      )}
    </div>
  )
}

function Nudge({
  words,
  value,
  onNudge,
}: {
  words: { label: string; earlier: string; later: string }
  value: number
  onNudge: (by: number) => void
}) {
  return (
    <span className="flex items-center gap-1">
      <Button
        variant="ink-ghost"
        size="icon-sm"
        aria-label={words.earlier}
        onClick={() => onNudge(-NUDGE_SEC)}
      >
        <Minus aria-hidden="true" />
      </Button>
      <span className="grid min-w-12 justify-items-center leading-tight">
        <span className="text-xs">{words.label}</span>
        <strong>{formatTenths(value)}</strong>
      </span>
      <Button
        variant="ink-ghost"
        size="icon-sm"
        aria-label={words.later}
        onClick={() => onNudge(NUDGE_SEC)}
      >
        <Plus aria-hidden="true" />
      </Button>
    </span>
  )
}

function NoRecording({
  song,
  problem,
  onRetry,
  onAddRecording,
}: {
  song: SongDto
  problem: PlayerProblem | null
  onRetry: () => void
  onAddRecording?: () => void
}) {
  const { practice } = useTexts("show")
  return (
    <div className="flex min-w-0 items-center gap-4 py-4 pl-5">
      <div className="grid flex-1 justify-items-start gap-3 pr-5">
        <p role={problem ? "alert" : undefined} className="text-pretty">
          {problem
            ? practice.problems[problem]
            : song.recordingUrl
              ? practice.opensElsewhere
              : practice.noRecording}
        </p>
        <div className="flex flex-wrap gap-2">
          {song.recordingUrl ? (
            <OutsideLink
              href={song.recordingUrl}
              icon={ExternalLink}
              variant="ink"
              size="sm"
              className="min-h-8"
            >
              {practice.openRecording}
            </OutsideLink>
          ) : (
            <Button
              variant="ink"
              size="sm"
              nativeButton={false}
              render={
                <a
                  href={youTubeSearch(`${song.title} ${song.artist}`)}
                  target="_blank"
                  rel="noreferrer"
                />
              }
            >
              <ExternalLink data-icon="inline-start" aria-hidden="true" />
              {practice.lookOnYouTube}
            </Button>
          )}
          {problem && (
            <Button variant="ink-outline" size="sm" onClick={onRetry}>
              {practice.tryAgain}
            </Button>
          )}
          {onAddRecording && (
            <Button variant="ink-outline" size="sm" onClick={onAddRecording}>
              {song.recordingUrl ? practice.changeLink : practice.addLink}
            </Button>
          )}
        </div>
      </div>
      {!song.recordingUrl && (
        <CoverArt
          cover={song.cover}
          className="w-2/5 shrink-0 self-stretch bg-transparent"
        />
      )}
    </div>
  )
}
