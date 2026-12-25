import { cameraOf } from "@/features/backstage/album-path"
import { letGo, takeBackPrint, type Whose } from "@/features/backstage/let-go"
import {
  askedAbout,
  forgetPicked,
  pick,
} from "@/features/backstage/picked-files"
import { followed, onAnswer } from "@/features/backstage/queue"
import { notify } from "@/lib/notify"
import { outcomeWords } from "@/pages/show/pictures/camera/outcome-words"
import {
  again,
  decided,
  heard,
  whatBecame,
  type Last,
  type Print,
} from "@/pages/show/pictures/camera/taking"
import { textsNow } from "@/texts"

/** As long as somebody waits for an answer. */
export const LATE_MS = 5000

/** The toast that stands now. */
let line: ((words: string | null) => void) | undefined
/** The next print is before the person: "Undo" would put the last one in its place. */
export const closeLine = () => line?.(null)

export interface Leaving extends Whose {
  /** Opens the page of the camera again. */
  open: (path: string) => void
  /** Afterwards the lists on the page know of them. */
  onDone: () => void
}

/**
 * The page has closed after the decision, or without one: a toast on the page below says what the line would have said,
 * and "Undo" opens the print again.
 */
export function goOnInToast(
  print: Print,
  wasDropped: boolean,
  { open, onDone, ...whose }: Leaving
) {
  let last: Last = decided(print, wasDropped)
  const words = () => outcomeWords(textsNow(), whatBecame(last))
  const stops: (() => void)[] = []
  const stop = () => {
    for (const each of stops) each()
    // Nobody reads the toast any more. What is refused from now on gets a message of its own.
    for (const { id } of print.pictures) followed.delete(id)
  }
  const say = (line = notify.line(
    words(),
    {
      label: textsNow().common.undo,
      run: () => {
        if (!wasDropped) void takeBackPrint(print, whose).then(onDone)
        pick(whose.spaceId, {
          print: again(last, () => crypto.randomUUID()),
        })
        open(cameraOf(whose.spaceId))
      },
    },
    stop
  ))
  if (wasDropped) return
  stops.push(
    onAnswer((id, _spaceId, now) => {
      last = heard(last, id, now)
      say(words())
    })
  )
  const late = setTimeout(() => {
    last = { ...last, isLate: true }
    say(words())
  }, LATE_MS)
  stops.push(() => clearTimeout(late))
  void letGo(print, whose).then((left) => {
    onDone()
    if (!left) return
    pick(whose.spaceId, { print: left, hasNoRoom: true })
    open(cameraOf(whose.spaceId))
  })
}

/**
 * Somebody went away with a print before them. Nothing was sent: one press still does it, and the camera begins with it
 * the next time.
 */
export function sayUnseen(print: Print, leaving: Leaving) {
  const { backstage: t } = textsNow()
  pick(leaving.spaceId, { print })
  const isOver = askedAbout({
    print,
    hide: closeLine,
    show: () => sayUnseen(print, leaving),
  })
  line = notify.line(
    t.unseen({ n: print.pictures.length, isChosen: print.isChosen }),
    {
      label: t.send,
      run: () => {
        forgetPicked()
        goOnInToast(print, false, leaving)
      },
    },
    isOver
  )
}
