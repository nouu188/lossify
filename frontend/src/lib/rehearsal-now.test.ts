import { expect, it } from "vitest"

import { isOn, nowWords } from "@/lib/rehearsal-now"
import { en } from "@/test/setup-texts"

const r = { startsAt: "2026-12-23T12:00:00Z", endsAt: "2026-12-23T14:00:00Z" }
const at = (time: string) => Date.parse(`2026-12-23T${time}Z`)

it("is on from 15 minutes before the start until the end", () => {
  expect(isOn(r, at("11:44:59"))).toBe(false)
  expect(isOn(r, at("11:45:00"))).toBe(true)
  expect(isOn(r, at("13:59:59"))).toBe(true)
  expect(isOn(r, at("14:00:00"))).toBe(false)
})

it("counts down, and then says now", () => {
  expect(nowWords(en.core, r.startsAt, at("11:40:00"))).toBeNull()
  expect(nowWords(en.core, r.startsAt, at("11:50:30"))).toBe("Starts in 10 min")
  expect(nowWords(en.core, r.startsAt, at("11:59:30"))).toBe("Starts in 1 min")
  expect(nowWords(en.core, r.startsAt, at("12:00:00"))).toBe("Now")
})
