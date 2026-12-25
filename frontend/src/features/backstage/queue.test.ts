// @ts-expect-error The app has no types of Node, and only this test needs it.
import { Blob as NodeBlob } from "node:buffer"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { forgetServer } from "@/app/api/server-watch"
import { fakeIndexedDb } from "@/features/backstage/fake-indexed-db.fixture"
import { hasWaiting } from "@/features/backstage/here"
import {
  countHeld,
  dropOld,
  flush,
  heldOf,
  keep,
  meaning,
  onAnswer,
  restoreHeld,
  sendAtOnce,
  takeBack,
  WAITS_MS,
  type Became,
} from "@/features/backstage/queue"
import { json, stubApi } from "@/test/api"

const whose = { userId: "u", spaceId: "s" }
const facts = (id: string, more = {}) => ({
  ...whose,
  id,
  note: "",
  takenAt: 1,
  isKept: false,
  ...more,
})

// The requests here are Node's, and they refuse the forms and blobs of jsdom.
const NodeFormData = (await new Response(new URLSearchParams()).formData())
  .constructor as typeof FormData
const files = { picture: new NodeBlob(["big"]), small: new NodeBlob(["small"]) }
const problem = (status: number, more = {}) =>
  json({ type: "about:blank", title: "x", status, code: "x", ...more }, status)

let db: ReturnType<typeof fakeIndexedDb>
let news: [string, Became][]
let stop: () => void
beforeEach(() => {
  forgetServer()
  db = fakeIndexedDb()
  vi.stubGlobal("indexedDB", db.indexedDB)
  vi.stubGlobal("Blob", NodeBlob)
  vi.stubGlobal("FormData", NodeFormData)
  news = []
  stop = onAnswer((id, _spaceId, now) => news.push([id, now]))
})
afterEach(() => {
  stop()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  localStorage.clear()
})
const asked = (requests: Request[]) =>
  requests.map(({ method, url }) => `${method} ${url.split("/").at(-1)}`)

describe("what an answer means", () => {
  it.each([
    [200, undefined, "done"],
    [204, undefined, "done"],
    [0, undefined, "later"],
    [401, undefined, "later"],
    [429, undefined, "later"],
    [503, undefined, "later"],
    [409, "backstage/max-day", "later"],
    [409, "backstage/max", "refused"],
    [403, "backstage/only-admins", "refused"],
    [413, "backstage/not-a-picture", "refused"],
    [422, "field/too-long", "refused"],
  ])("%i %s: %s", (status, reason, means) =>
    expect(meaning(status, reason)).toBe(means)
  )
})

describe("the queue", () => {
  it("sends one after the other, oldest first, and keeps nothing that has arrived", async () => {
    const requests = stubApi(() => json({ isThere: true }))
    await keep(facts("a"), files)
    await keep(facts("b"), files)
    expect(hasWaiting()).toBe(true)
    await flush("u")
    expect(asked(requests)).toEqual(["PUT a", "PUT b"])
    expect(news).toEqual([
      ["a", { is: "there" }],
      ["b", { is: "there" }],
    ])
    expect(db.rows.size).toBe(0)
    expect(hasWaiting()).toBe(false)
  })

  it("takes along what is added while it runs", async () => {
    let second: Promise<unknown> | undefined
    const requests = stubApi(() => {
      second ??= keep(facts("b"), files).then(() => flush("u"))
      return json({ isThere: true })
    })
    await keep(facts("a"), files)
    await flush("u")
    await second
    expect(asked(requests)).toEqual(["PUT a", "PUT b"])
  })

  it("keeps everything without a connection, and asks for one picture only", async () => {
    const requests = stubApi(() => Promise.reject(new TypeError("offline")))
    await keep(facts("a"), files)
    await keep(facts("b"), files)
    await flush("u")
    expect(requests).toHaveLength(1)
    expect(await heldOf("u")).toHaveLength(2)
    // The other one is not asked for, and its page hears at once why nothing happens.
    expect(news).toEqual([
      ["a", { is: "later" }],
      ["b", { is: "later" }],
    ])
  })

  it("keeps what is refused with its reason, and does not ask again", async () => {
    const requests = stubApi(() => problem(409, { reason: "backstage/max" }))
    await keep(facts("a"), files)
    await flush("u")
    await flush("u")
    expect(requests).toHaveLength(1)
    expect(await heldOf("u")).toMatchObject([
      { id: "a", state: "refused", because: { reason: "backstage/max" } },
    ])
  })

  it("stores the reason of the field, not that some field is wrong", async () => {
    stubApi(() =>
      problem(422, {
        reason: "check-fields",
        errors: [
          { path: "picture", message: "x", reason: "backstage/not-a-picture" },
        ],
      })
    )
    await keep(facts("a"), files)
    await flush("u")
    expect(await heldOf("u")).toMatchObject([
      { because: { reason: "backstage/not-a-picture" } },
    ])
  })

  it("waits an hour when the day is full, and only for this show", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1000 })
    const requests = stubApi(({ url }) =>
      url.includes("/spaces/s/")
        ? problem(409, {
            reason: "backstage/max-day",
            values: { max: 30 },
          })
        : json({ isThere: true })
    )
    await keep(facts("a"), files)
    await keep(facts("b"), files)
    await keep(facts("c", { spaceId: "other" }), files)
    await flush("u")
    expect(asked(requests)).toEqual(["PUT a", "PUT c"])
    expect(news[0]).toEqual([
      "a",
      {
        is: "later",
        because: { reason: "backstage/max-day", values: { max: 30 } },
      },
    ])
    vi.setSystemTime(1000 + 3_600_001)
    await flush("u")
    // After so long the server may sleep: first whether it is there, then the bytes.
    expect(asked(requests).slice(2)).toEqual([
      "GET health",
      "HEAD favicon.svg",
      "PUT a",
    ])
  })

  it.each([
    { reason: "database-full", saved: "no" },
    { reason: "pictures/paused", values: { from: "2027-01-01" } },
  ])(
    "waits an hour too with $reason, and does not call that tomorrow",
    async (why) => {
      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() })
      const requests = stubApi(() => problem(503, why))
      await keep(facts("a"), files)
      await flush("u")
      expect(news).toEqual([["a", { is: "later", because: undefined }]])
      vi.setSystemTime(Date.now() + 60_000)
      await flush("u")
      expect(asked(requests)).toEqual(["PUT a"])
      expect(await countHeld()).toBe(1)
    }
  )

  it("keeps a picture when a proxy answers for a server that is starting, even with a page that says OK", async () => {
    stubApi(
      () =>
        new Response("<!doctype html>Starting", {
          headers: { "content-type": "text/html" },
        })
    )
    await keep(facts("a"), files)
    await flush("u")
    expect(news).toEqual([["a", { is: "later", because: undefined }]])
    expect(await countHeld()).toBe(1)
  })

  it("sends nothing of somebody else", async () => {
    const requests = stubApi(() => json({ isThere: true }))
    await keep(facts("a", { userId: "other" }), files)
    await flush("u")
    expect(requests).toHaveLength(0)
    expect(await heldOf("u")).toEqual([])
    // Signing out would still delete it.
    expect(await countHeld()).toBe(1)
  })

  it("says when the picture was deleted meanwhile", async () => {
    stubApi(() => json({ isThere: false }))
    await keep(facts("a"), files)
    await flush("u")
    expect(news).toEqual([["a", { is: "gone" }]])
    expect(db.rows.size).toBe(0)
  })

  it("drops what has waited for a week", async () => {
    await keep(facts("a"), files)
    await dropOld(Date.now() + WAITS_MS - 1000)
    expect(db.rows.size).toBe(1)
    await dropOld(Date.now() + WAITS_MS + 1000)
    expect(db.rows.size).toBe(0)
  })

  it("fails to keep when there is no room, and can still send at once", async () => {
    db.state.isFull = true
    await expect(keep(facts("a"), files)).rejects.toThrow()
    stubApi(() => json({ isThere: true }))
    expect(await sendAtOnce(facts("a"), files)).toEqual({ is: "there" })
    stubApi(() => Promise.reject(new TypeError("offline")))
    expect(await sendAtOnce(facts("b"), files)).toEqual({ is: "later" })
  })
})

describe("taking back", () => {
  it("asks nobody about a picture that was never sent", async () => {
    const requests = stubApi(() => new Response(null, { status: 204 }))
    await keep(facts("a"), files)
    await takeBack({ ...whose, id: "a" })
    expect(requests).toHaveLength(0)
    expect(db.rows.size).toBe(0)
  })

  it("deletes one that is on its way, whatever comes of that", async () => {
    let arrive = () => {}
    const requests = stubApi(({ method }) =>
      method === "PUT"
        ? new Promise<Response>((done) => {
            arrive = () => done(json({ isThere: true }))
          })
        : new Response(null, { status: 204 })
    )
    await keep(facts("a"), files)
    const sending = flush("u")
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    await takeBack({ ...whose, id: "a" })
    arrive()
    await sending
    expect(asked(requests)).toEqual(["PUT a", "DELETE a"])
    expect(db.rows.size).toBe(0)
  })

  it("remembers the wish without a connection, and says it before anything else", async () => {
    let isOnline = false
    const requests = stubApi(() =>
      isOnline
        ? new Response(null, { status: 204 })
        : Promise.reject(new TypeError("offline"))
    )
    await keep(facts("a"), files)
    await flush("u")
    await takeBack({ ...whose, id: "a" })
    // It is no picture that waits, but something is left to do.
    expect(await heldOf("u")).toEqual([])
    expect(hasWaiting()).toBe(true)
    await keep(facts("b"), files)
    isOnline = true
    requests.length = 0
    await flush("u")
    expect(asked(requests)[0]).toBe("DELETE a")
    expect(db.rows.size).toBe(0)
  })

  it("comes back under a new id once the server may know the old one", async () => {
    stubApi(() => problem(409, { reason: "backstage/max" }))
    const held = await keep(facts("a"), files)
    await restoreHeld(held)
    expect(await heldOf("u")).toMatchObject([{ id: "a" }])
    await flush("u")
    const [refused] = await heldOf("u")
    await takeBack({ ...whose, id: "a" })
    await restoreHeld(refused)
    const [again] = await heldOf("u")
    expect(again.id).not.toBe("a")
    expect(again).toMatchObject({ state: "waiting", wasTried: false })
  })
})
