import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { useState } from "react"
import { Provider } from "react-redux"
import { afterEach, describe, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { HOUR, type Interval, zonedParts } from "@/contracts/logic"
import { clockAt } from "@/lib/hour-rows"
import { EveryHour } from "@/pages/show/rehearsals/planner/every-hour"
import type { Situation } from "@/pages/show/rehearsals/planner/hour-counts"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"

const TZ = "Asia/Ho_Chi_Minh"
const time = (ymd: string, from: number, to: number): Interval => ({
  start: clockAt(ymd, 0, TZ) + from * HOUR,
  end: clockAt(ymd, 0, TZ) + to * HOUR,
})
const planned = {
  id: "r",
  spaceId: "show",
  location: "",
  calledMemberIds: ["an"],
  ...time("2027-01-02", 9, 11),
}
/** On Monday morning. The show is on Thursday of the third week. */
const SITUATION: Situation = {
  ids: ["an", "binh", "chi"],
  slotsByMember: new Map([
    ["an", [time("2026-12-29", 18, 22), time("2027-01-02", 14, 18)]],
    ["binh", [time("2027-01-02", 14, 22), time("2027-01-05", 19, 21)]],
  ]),
  others: [planned],
  spaceId: "show",
  showStart: clockAt("2027-01-14", 19, TZ),
  now: clockAt("2026-12-28", 6, TZ),
  timeZone: TZ,
}

function open(situation = SITUATION, chosen: Interval[] = []) {
  const picked = vi.fn((start: number) => {
    const { ymd, hm } = zonedParts(start, TZ)
    return `${ymd} ${hm}`
  })
  function Planner() {
    const [week, setWeek] = useState<string | null>(null)
    const [times, setTimes] = useState(chosen)
    const [open, setOpen] = useState<number[]>([])
    return (
      <EveryHour
        situation={situation}
        chosen={times}
        durationMinutes={120}
        usualStart="19:00"
        week={week}
        onWeek={setWeek}
        open={open}
        onOpen={setOpen}
        onPick={(start) => {
          picked(start)
          setTimes([{ start, end: start + 2 * HOUR }])
        }}
        ask={(ids, monday) => (
          <p>
            Ask {ids.join(", ")} about {monday}
          </p>
        )}
      />
    )
  }
  // Before the session is there it is the club's usual time zone.
  stubApi(() => json({ memberships: [] }))
  render(
    <Provider store={store}>
      <Planner />
    </Provider>
  )
  return { picked: () => picked.mock.results.map(({ value }) => value) }
}
const hour = (name: string | RegExp) => screen.getByRole("button", { name })
const showWeek = (name: RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }))
const pressed = () =>
  within(screen.getByRole("grid"))
    .queryAllByRole("button", { pressed: true })
    .map((button) => button.getAttribute("aria-label"))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("every hour of a week", () => {
  it("chooses nothing on arrival, and says how many are free in every hour", () => {
    const { picked } = open()
    expect(picked()).toEqual([])
    expect(pressed()).toEqual([])
    expect(hour("Sat 2 Jan, 14:00–15:00, 2 free")).toHaveTextContent("2")
    expect(hour("Sat 2 Jan, 18:00–19:00, 1 free")).toBeVisible()
    expect(hour("Sun 3 Jan, 18:00–19:00, 0 free")).toBeVisible()
    // Who rehearses is not free, and the rehearsal shows.
    expect(
      hour("Sat 2 Jan, 09:00–10:00, 0 free, rehearsal already planned")
    ).toBeVisible()
    expect(screen.getByText("Rehearsal already planned")).toBeVisible()
  })

  it("begins the rehearsal where somebody presses, and frames all of it", () => {
    const { picked } = open()
    fireEvent.click(hour(/^Sat 2 Jan, 17:00/))
    expect(picked()).toEqual(["2027-01-02 17:00"])
    expect(pressed()).toEqual([
      "Sat 2 Jan, 17:00–18:00, 2 free",
      "Sat 2 Jan, 18:00–19:00, 1 free",
    ])
    fireEvent.click(hour(/^Most people free/))
    expect(picked().at(-1)).toBe("2027-01-02 16:00")
  })

  it("counts the halves of an hour that somebody opens, and begins a rehearsal at half past", () => {
    const later = time("2026-12-30", 17.5, 22)
    const { picked } = open({
      ...SITUATION,
      slotsByMember: new Map([...SITUATION.slotsByMember, ["chi", [later]]]),
    })
    // Not by itself: with many people nearly every hour would be open.
    expect(hour("Wed 30 Dec, 17:00–18:00, 0 free")).toBeVisible()
    fireEvent.click(hour("17–18, half hours"))
    expect(hour("Wed 30 Dec, 17:00–17:30, 0 free")).toBeVisible()
    fireEvent.click(hour("Wed 30 Dec, 17:30–18:00, 1 free"))
    expect(picked()).toEqual(["2026-12-30 17:30"])
    expect(pressed()).toEqual([
      "Wed 30 Dec, 17:30–18:00, 1 free",
      "Wed 30 Dec, 18:00–19:00, 1 free",
      "Wed 30 Dec, 19:00–20:00, 1 free",
    ])
    showWeek(/^Next week/)
    expect(hour("Wed 6 Jan, 17:30–18:00, 0 free")).toBeVisible()
    fireEvent.click(hour("17–17:30, half hours"))
    expect(hour("Wed 6 Jan, 17:00–18:00, 0 free")).toBeVisible()
  })

  it("keeps the choice when another week is on show, and says in which week it lies", () => {
    const { picked } = open()
    fireEvent.click(hour(/^Sat 2 Jan, 17:00/))
    showWeek(/^Next week/)
    expect(hour(/^Tue 5 Jan, 19:00–20:00, 1 free/)).toBeVisible()
    expect(pressed()).toEqual([])
    expect(hour(/^This week.*has the chosen time/)).toBeVisible()
    showWeek(/^This week/)
    expect(pressed()).toHaveLength(2)
    expect(picked()).toHaveLength(1)
  })

  it("says who is missing in exactly that week", () => {
    open()
    expect(hour(/^This week.*1 not sure/)).toBeVisible()
    expect(
      screen.getByText("1 of 3 people hasn't marked free time for this week.")
    ).toBeVisible()
    expect(screen.getByText("Ask chi about 2026-12-28")).toBeVisible()
    showWeek(/^Next week/)
    expect(screen.getByText("Ask an, chi about 2027-01-04")).toBeVisible()
  })

  it("shows no hours when nobody has marked any, and the week of the show is the last", () => {
    open()
    showWeek(/^In 2 weeks/)
    expect(
      screen.getByText(
        "Nobody has marked free time for 11–17 Jan. Remind everyone, or choose a time yourself."
      )
    ).toBeVisible()
    expect(screen.getByText("Ask an, binh, chi about 2027-01-11")).toBeVisible()
    expect(screen.queryByRole("grid")).toBeNull()
    expect(screen.queryByRole("button", { name: /^In 3 weeks/ })).toBeNull()
  })

  it("says it all in Vietnamese", () => {
    open()
    inVietnamese()
    expect(
      hour(
        /^Thứ\sBảy\s2\/1, từ 09:00 đến 10:00, 0\sngười rảnh, đã có buổi tập$/
      )
    ).toBeVisible()
    showWeek(/^2\stuần nữa/)
    expect(
      screen.getByText(
        "Chưa ai điền giờ rảnh tuần 11–17/1. Nhắc mọi người điền, hoặc tự chọn giờ."
      )
    ).toBeVisible()
  })
})
