import {
  useImperativeHandle,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type RefObject,
} from "react"

import { CloseOnBack } from "@/components/shared/close-on-back"
import { offsetFrom } from "@/components/shared/field-place"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { findTime, minutesBetweenHm, timeOptions, typeOn } from "@/lib/clock"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** Longer than from one key to the next of the same time. */
const TYPING_MS = 1000
/** As many rows as the list shows in full. */
const PAGE = 7
/**
 * The rows at the ends are cut through their figures, so that everybody sees that the list goes on: half a row above
 * and below when the chosen time is in the middle, half a row below while the list stands at its beginning.
 */
const MIDDLE =
  "max-h-[min(var(--available-height),18rem)] pointer-coarse:max-h-[min(var(--available-height),22rem)]"
const AT_AN_END =
  "max-h-[min(var(--available-height),17.125rem)] pointer-coarse:max-h-[min(var(--available-height),20.875rem)]"

/**
 * The one field for a time, on the 24-hour clock: "19:30". Its list opens with the chosen time in the middle. Typing
 * "19", "1930" or "19:30" goes there, in the list and also while it is closed.
 */
export function TimeSelect({
  value,
  onChange,
  onBlur,
  onKeyDown,
  times,
  minutes,
  end,
  emptyLabel,
  placeholder = emptyLabel,
  className,
  ref,
  ...props
}: Omit<ComponentProps<typeof SelectTrigger>, "value" | "onChange"> & {
  value: string
  onChange: (hm: string) => void
  /** Only these, instead of the whole day. */
  times?: string[]
  /** Every half hour, unless something may begin in between. */
  minutes?: 15 | 30
  /** The end of what begins at `of`: later times only, up to `maxHours`, each with its length. "24:00" ends the day. */
  end?: { of: string; maxHours: number }
  /** For a time that may stay open: the row without one. */
  emptyLabel?: string
  /** What the field says without a time, where that is something else. */
  placeholder?: string
}) {
  const t = useTexts()
  const [open, setOpen] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  /** Where the list begins is settled once, when it opens. */
  const isPlaced = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)
  // The form wants the field as well, for the first mistake.
  useImperativeHandle(ref, () => trigger.current!, [])
  const typed = useRef({ text: "", at: 0 })
  const lengthOf = (hm: string) => (end ? minutesBetweenHm(end.of, hm) : 0)
  const options =
    times ??
    timeOptions({ includeMidnight: !!end, minutes, current: value }).filter(
      (hm) => !end || (lengthOf(hm) > 0 && lengthOf(hm) <= end.maxHours * 60)
    )

  const places = emptyLabel ? ["", ...options] : options
  const place = places.indexOf(value)
  const isAtAnEnd = place < 4 || place > places.length - 5
  // Where every other row is a full hour, bold ones would only be stripes.
  const hoursStandOut = minutes === 15 || times !== undefined

  /** The time that the keys so far mean. undefined: this key is none of a time. */
  const find = ({ key, timeStamp, ctrlKey, metaKey }: KeyboardEvent) => {
    if (!/^([\dh:.]|Backspace)$/.test(key) || ctrlKey || metaKey) return
    const { text, at } = typed.current
    typed.current = {
      text: typeOn(timeStamp - at < TYPING_MS ? text : "", key),
      at: timeStamp,
    }
    return findTime(options, typed.current.text)
  }

  return (
    <Select
      value={value}
      onValueChange={(hm) => hm !== null && onChange(hm)}
      open={open}
      onOpenChange={(next) => {
        isPlaced.current = false
        typed.current.text = ""
        setOpen(next)
      }}
    >
      <SelectTrigger
        ref={trigger}
        className={cn(!value && "text-muted-foreground", className)}
        {...props}
        onKeyDown={(event) => {
          const hm = find(event)
          if (hm !== undefined) event.preventBaseUIHandler()
          if (hm && hm !== value) onChange(hm)
          onKeyDown?.(event)
        }}
        onBlur={(event) => {
          if (list.current?.contains(event.relatedTarget)) return
          typed.current.text = ""
          onBlur?.(event)
        }}
      >
        {value || placeholder}
      </SelectTrigger>
      <SelectContent
        ref={list}
        aria-label={t.fields.times}
        // The lengths may need more than the field has: towards the middle of the page there is room.
        align={end ? "end" : "start"}
        sideOffset={({ side }) =>
          offsetFrom(trigger.current, side === "top" ? "top" : "bottom")
        }
        className={isAtAnEnd ? AT_AN_END : MIDDLE}
        // The first moment when it is in sight.
        onFocus={() => {
          if (isPlaced.current) return
          isPlaced.current = true
          const chosen = rowsOf(list).find(isChosen)
          if (chosen) intoTheMiddle(list, chosen)
        }}
        onKeyDown={(event) => {
          const rows = rowsOf(list)
          const focused = rows.findIndex((r) => r === document.activeElement)
          // A mouse that has left the list took the highlight along: the keys go on from the chosen time.
          const at = focused < 0 ? rows.findIndex(isChosen) : focused
          const step = {
            PageUp: -PAGE,
            PageDown: PAGE,
            ...(focused < 0 && { ArrowUp: 0, ArrowDown: 0 }),
          }[event.key]
          const hm = find(event)
          const next = hm
            ? rows.find((row) => row.dataset.time === hm)
            : step !== undefined
              ? rows[Math.max(0, Math.min(rows.length - 1, at + step))]
              : undefined
          if (hm !== undefined || step !== undefined) {
            event.preventDefault()
            event.preventBaseUIHandler()
          }
          if (next) intoTheMiddle(list, next)
          next?.focus({ preventScroll: true })
          // As with a list of the browser: the time is taken, and the keyboard goes on from the field, either way.
          if (event.key === "Tab") {
            event.preventBaseUIHandler()
            const chosen = rows[at]?.dataset.time
            if (chosen !== undefined && chosen !== value) onChange(chosen)
            setOpen(false)
            trigger.current?.focus()
          }
        }}
      >
        {open && <CloseOnBack onBack={() => setOpen(false)} />}
        {emptyLabel && <TimeItem value="">{emptyLabel}</TimeItem>}
        {options.map((hm) => (
          <TimeItem key={hm} value={hm}>
            {/* Among many times the eye looks for the full hours first. */}
            <span
              className={cn(
                "inline-block w-[3.1em]",
                (hm === value || (hoursStandOut && hm.endsWith("00"))) &&
                  "font-semibold"
              )}
            >
              {hm}
            </span>{" "}
            {end && (
              <span className="whitespace-nowrap text-muted-foreground">
                {t.units.minutes(lengthOf(hm))}
              </span>
            )}
          </TimeItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function TimeItem({ value, ...props }: ComponentProps<typeof SelectItem>) {
  return (
    <SelectItem value={value} data-time={value} className="pr-7" {...props} />
  )
}

type List = RefObject<HTMLDivElement | null>

const rowsOf = (list: List) => [
  ...(list.current?.querySelectorAll<HTMLElement>("[data-time]") ?? []),
]

const isChosen = (row: HTMLElement) =>
  row.getAttribute("aria-selected") === "true"

function intoTheMiddle({ current }: List, row: HTMLElement) {
  if (!current) return
  const top = row.offsetTop - current.offsetTop
  current.scrollTop = top - (current.clientHeight - row.offsetHeight) / 2
}
