import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import {
  answerTimes,
  rehearsalPollsApi,
} from "@/app/api/endpoints/rehearsal-polls"
import { rehearsalsApi } from "@/app/api/endpoints/rehearsals"
import { store } from "@/app/store"
import type { RehearsalPollDto } from "@/contracts/api"
import { aPoll, aPollTime, says } from "@/lib/polls.fixture"
import { json, stubApi } from "@/test/api"

const me = { memberId: "me", name: "me" }
let onServer: RehearsalPollDto
/** Answers wait here until the test lets them through. */
let gates: ((response?: Response) => void)[]
let sent: { timeId: string; reply: string | null }[][]

beforeEach(async () => {
  onServer = aPoll([aPollTime(5), aPollTime(6)])
  gates = []
  sent = []
  store.dispatch(api.util.resetApiState())
  stubApi(async (request) => {
    if (request.method === "GET") return json([onServer])
    const { answers } = await request.json()
    sent.push(answers)
    return new Promise<Response>((resolve) =>
      gates.push((response = json(onServer)) => resolve(response))
    )
  })
  await store.dispatch(rehearsalPollsApi.endpoints.listPolls.initiate("s"))
})
afterEach(() => vi.unstubAllGlobals())

const poll = () =>
  rehearsalPollsApi.endpoints.listPolls.select("s")(store.getState()).data![0]
const mine = (i = 0) =>
  poll().times[i].answers.find((a) => a.memberId === "me")?.reply
const answer = (timeId: string, reply: "yes" | "late" | "no" | null) =>
  store.dispatch(answerTimes(poll(), me, [{ timeId, reply }]))
const arrived = (n: number) => vi.waitFor(() => expect(sent).toHaveLength(n))
const refusal = () =>
  json({ status: 409, code: "poll/closed", title: "Closed" }, 409)

it("shows an answer at once, and goes back when it is refused", async () => {
  const done = answer("t5", "yes")
  expect(mine()).toBe("yes")
  expect(poll().times[0].counts).toEqual({ yes: 1, late: 0, no: 0, none: 2 })
  await arrived(1)
  gates[0](refusal())
  const { error, isLast } = await done
  expect(error).toBeDefined()
  expect(isLast("t5")).toBe(true)
  expect(mine()).toBeUndefined()
  expect(poll().times[0].counts).toEqual({ yes: 0, late: 0, no: 0, none: 3 })
})

it("sends two answers to one time in the order they were given", async () => {
  const first = answer("t5", "yes")
  const second = answer("t5", "no")
  expect(mine()).toBe("no")
  await arrived(1)
  expect(sent[0]).toEqual([{ timeId: "t5", reply: "yes" }])
  gates[0]()
  await first
  await arrived(2)
  expect(sent[1]).toEqual([{ timeId: "t5", reply: "no" }])
  gates[1]()
  const { error } = await second
  expect(error).toBeUndefined()
  expect(mine()).toBe("no")
})

it("does not wait for an answer to another time", async () => {
  void answer("t5", "yes")
  void answer("t6", "no")
  await arrived(2)
  gates.forEach((open) => open())
})

it("falls back to the answer before when only the second one is refused", async () => {
  const first = answer("t5", "yes")
  const second = answer("t5", "no")
  await arrived(1)
  onServer = aPoll([aPollTime(5, [says("me", "yes")]), aPollTime(6)])
  gates[0]()
  await first
  await arrived(2)
  gates[1](refusal())
  await second
  expect(mine()).toBe("yes")
})

it("does not offer an answer again that has been replaced", async () => {
  const first = answer("t5", "yes")
  const second = answer("t5", "no")
  await arrived(1)
  gates[0](refusal())
  const { error, isLast } = await first
  expect(error).toBeDefined()
  expect(isLast("t5")).toBe(false)
  // The later one still counts.
  expect(mine()).toBe("no")
  await arrived(2)
  gates[1]()
  await second
})

it("keeps an answer that is on its way when the list is read meanwhile", async () => {
  const done = answer("t5", "late")
  await arrived(1)
  await store.dispatch(
    rehearsalPollsApi.endpoints.listPolls.initiate("s", { forceRefetch: true })
  )
  expect(mine()).toBe("late")
  onServer = aPoll([aPollTime(5, [says("me", "late")]), aPollTime(6)])
  gates[0]()
  await done
  expect(mine()).toBe("late")
})

it("takes the question off the page as soon as its time is set, also when reading is slow", async () => {
  const rehearsal = (id: string, startsAt: string) => ({
    id,
    startsAt,
    calledMemberIds: [],
    again: null,
  })
  const later = rehearsal("later", "2027-01-09T12:00:00.000Z")
  const set = rehearsal("p", onServer.times[0].startsAt)
  let reads = 0
  vi.unstubAllGlobals()
  stubApi((request) => {
    if (request.method === "POST")
      return json({ rehearsal: set, warnings: [], undoId: "u" })
    // The first of each list arrives, the next one takes for ever.
    if (++reads > 1) return new Promise<Response>(() => {})
    return json([later])
  })
  const { listRehearsals } = rehearsalsApi.endpoints
  const rehearsals = store.dispatch(listRehearsals.initiate("s"))
  await rehearsals
  await store.dispatch(
    rehearsalPollsApi.endpoints.setTime.initiate({
      sid: "s",
      id: "p",
      body: { timeId: "t5", version: 1 },
    })
  )
  expect(poll()).toBeUndefined()
  expect(listRehearsals.select("s")(store.getState()).data).toEqual([
    set,
    later,
  ])
  rehearsals.unsubscribe()
})
