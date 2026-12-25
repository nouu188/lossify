import { Calendar } from "lucide-react"
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react"

import { CloseOnBack } from "@/components/shared/close-on-back"
import {
  placeCalendar,
  type CalendarPlace,
} from "@/components/shared/field-place"
import { MonthPicker, type DayMark } from "@/components/shared/month-picker"
import { FieldError } from "@/components/states/field-error"
import { Input } from "@/components/ui/input"
import { Popover, PopoverClose, PopoverContent } from "@/components/ui/popover"
import { todayYmd } from "@/contracts/logic"
import { cn } from "@/lib/utils"
import { useFormat } from "@/hooks/use-format"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useNow } from "@/hooks/use-now"
import { dayOfYmd } from "@/lib/month-grid"
import { readDay } from "@/lib/read-day"
import { useTexts } from "@/texts"

/**
 * The one field for a day, "YYYY-MM-DD" or "". It is written as the app writes days. A press opens the month: with a
 * mouse the caret stays in the field, so the date can be typed as well, and the month follows. A finger gets the
 * calendar alone, without the keyboard of the phone. What cannot be read as a day stays there, with a word about it.
 */
export function DateField({
  id,
  value,
  onChange,
  onBlur,
  error,
  marks,
  legend,
  disabled,
  ref,
  "aria-describedby": describedBy,
}: {
  id: string
  value: string
  onChange: (ymd: string) => void
  onBlur?: () => void
  /** What the form says about it. */
  error?: string
  /** What some days have already, and `legend` what it means. */
  marks?: Map<string, DayMark>
  legend?: ReactNode
  disabled?: boolean
  ref?: Ref<HTMLInputElement>
  "aria-describedby"?: string
}) {
  const { common, dates, fields } = useTexts()
  const { timeZone } = useFormat()
  const today = todayYmd(timeZone, useNow())
  const isTouch = useMediaQuery("(pointer: coarse)")
  const calendarId = useId()
  const box = useRef<HTMLDivElement>(null)
  const calendar = useRef<HTMLDivElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  /** The keyboard goes on in the calendar, not in the field. */
  const [isInside, setIsInside] = useState(false)
  /** Stays as it is while the calendar closes. */
  const [place, setPlace] = useState<CalendarPlace>()
  /** A finger has been here last: no frame around a field that nobody types in. */
  const [isQuiet, setIsQuiet] = useState(false)
  /** Somebody has gone on to another field: the focus stays there when the calendar closes. */
  const isLeft = useRef(false)
  const [draft, setDraft] = useState<{ text: string; isWrong: boolean }>()
  // A day that comes from elsewhere, such as one of the best times, takes the place of a wrong text.
  const typed = draft?.isWrong && value ? undefined : draft

  const months = Array.from({ length: 12 }, (_, i) =>
    dates.month({ month: i + 1 })
  )
  const isEmpty = typed?.text.trim() === ""
  const found = typed && !isEmpty ? readDay(typed.text, today, months) : null
  const typedDay = found && "ymd" in found ? found.ymd : ""
  /** The text becomes a day, or says that it is none. */
  const settle = () => {
    if (!typed) return
    setDraft(isEmpty || typedDay ? undefined : { ...typed, isWrong: true })
    if (typedDay !== value) onChange(typedDay)
  }
  const input = () => box.current?.querySelector("input") ?? null
  const day = () =>
    calendar.current?.querySelector<HTMLElement>(
      '[role=gridcell][tabindex="0"]'
    )
  const show = (inside: boolean) => {
    const field = input()
    if (!field) return
    isLeft.current = false
    setIsQuiet(isTouch)
    setIsInside(inside)
    setPlace(placeCalendar(field, isTouch, legend !== undefined))
    setIsOpen(true)
  }
  /** Behind a whole date there is nothing to add: who types on means another one. */
  const startOver = (field: HTMLInputElement) => {
    if (!typed && field.selectionStart === field.value.length) field.select()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    setIsQuiet(false)
    if (event.key === "ArrowDown") {
      event.preventDefault()
      if (isOpen) {
        setIsInside(true)
        day()?.focus()
      } else show(true)
    } else if (event.key === "Enter" && (isOpen || typed?.isWrong === false)) {
      // What was understood stands in the field before anything is sent.
      event.preventDefault()
      settle()
      setIsOpen(false)
    } else if (event.key === "Tab" && isOpen) {
      // Before the focus moves, or it would have to pass the calendar.
      isLeft.current = true
      settle()
      setIsOpen(false)
    } else if (event.key === "Escape" && isOpen) {
      // Only the calendar: the form around it would close as well.
      event.stopPropagation()
      setIsOpen(false)
    } else if (
      /^[\p{L}\d]$/u.test(event.key) &&
      !event.ctrlKey &&
      !event.metaKey
    )
      startOver(event.currentTarget)
  }

  const isWrong = typed?.isWrong === true
  return (
    <div className="grid gap-1.5">
      <div ref={box} className="@container relative">
        <Input
          ref={ref}
          id={id}
          role="combobox"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={isOpen ? calendarId : undefined}
          aria-invalid={isWrong || error ? true : undefined}
          aria-describedby={
            [
              isWrong || error ? `${id}-error` : value && `${id}-day`,
              describedBy,
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
          // The calendar takes the place of the keyboard, and one that is plugged in still works.
          inputMode={isTouch ? "none" : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={fields.chooseDate}
          className={cn(
            // With large text the date needs the place of the picture.
            "pe-9 @max-[11.5rem]:pe-3",
            isQuiet &&
              "not-aria-invalid:focus-visible:border-input not-aria-invalid:focus-visible:ring-0"
          )}
          disabled={disabled}
          value={
            typed?.text ?? (value ? dates.dayAndYearShort(dayOfYmd(value)) : "")
          }
          onChange={(event) =>
            setDraft({ text: event.target.value, isWrong: false })
          }
          // On the press, as the lists do: the field may move before the release, when the one before it is left with a
          // mistake.
          onMouseDown={(event) => {
            if (isOpen || event.button !== 0) return
            show(isTouch)
            // A wrong text is there to be repaired: the caret goes where it was pressed.
            if (typed || isTouch) return
            event.preventDefault()
            event.currentTarget.focus()
            event.currentTarget.select()
          }}
          // A press on its label, or by a screen reader.
          onClick={() => !isOpen && show(isTouch)}
          onPaste={(event) => startOver(event.currentTarget)}
          onKeyDown={onKeyDown}
          onBlur={(event) => {
            if (calendar.current?.contains(event.relatedTarget)) return
            // A press where nothing can have the focus leaves it here.
            isLeft.current = event.relatedTarget !== null
            setIsQuiet(false)
            settle()
            setIsOpen(false)
            onBlur?.()
          }}
        />
        <Calendar
          className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 opacity-50 @max-[11.5rem]:hidden"
          aria-hidden="true"
        />
      </div>
      {value && (
        <span id={`${id}-day`} className="sr-only">
          {dates.dayAndYear(dayOfYmd(value))}
        </span>
      )}
      <div role={isWrong ? "alert" : undefined} className="empty:hidden">
        <FieldError
          id={`${id}-error`}
          message={
            !isWrong
              ? error
              : found && "missing" in found
                ? fields.noSuchDay(found.missing)
                : fields.wrongDate
          }
        />
      </div>
      <Popover
        open={isOpen}
        modal={isTouch || (isInside && "trap-focus")}
        onOpenChange={(next, { reason, event }) => {
          const isField = box.current?.contains(event.target as Node)
          if (!next && !(reason === "outside-press" && isField))
            setIsOpen(false)
        }}
      >
        <PopoverContent
          ref={calendar}
          id={calendarId}
          aria-label={fields.chooseDate}
          anchor={box}
          align="start"
          side={place?.side}
          sideOffset={place?.sideOffset}
          collisionAvoidance={{ side: "none", align: "shift" }}
          initialFocus={() => (isInside ? (day() ?? true) : false)}
          finalFocus={() => (isLeft.current ? false : input())}
          // With a mouse the caret stays in the field.
          onMouseDown={(event) => !isTouch && event.preventDefault()}
          // The tint of an ink is mixed with what it lies on.
          className="w-[clamp(19.25rem,var(--anchor-width),22rem)] gap-0 p-2 [--background:var(--popover)] pointer-coarse:w-[clamp(20.25rem,max(var(--anchor-width),100vw-2.5rem),24rem)]"
        >
          <CloseOnBack onBack={() => setIsOpen(false)} />
          {place?.over && (
            <p className="px-2 pt-1 text-muted-foreground">{place.over}</p>
          )}
          <MonthPicker
            chosen={typedDay || value || null}
            today={today}
            marks={marks}
            legend={legend}
            isSteady={place?.side === "top"}
            onPick={(ymd) => {
              setDraft(undefined)
              setIsOpen(false)
              if (ymd !== value) onChange(ymd)
            }}
          />
          {/* The way out for a screen reader, and what keeps the Tab key among the days. */}
          <PopoverClose className="sr-only">{common.close}</PopoverClose>
        </PopoverContent>
      </Popover>
    </div>
  )
}
