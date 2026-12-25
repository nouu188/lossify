import { afterEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { authApi } from "@/app/api/endpoints/auth"
import { availabilityApi } from "@/app/api/endpoints/availability"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { store } from "@/app/store"
import type { UpdateSpaceInput } from "@/contracts/api"
import { saveLineup, savedLineup } from "@/lib/stage-memory"
import { json, stubApi } from "@/test/api"

afterEach(() => {
  store.dispatch(api.util.resetApiState())
  vi.unstubAllGlobals()
})

it("knows the free time of somebody who was just added", async () => {
  let people = ["an"]
  stubApi(async (request) => {
    if (request.method === "POST") {
      people = ["an", "linh"]
      return json({ added: [] })
    }
    return json({
      from: "",
      to: "",
      members: people.map((memberId) => ({
        memberId,
        slots: [],
        busy: [],
        help: null,
      })),
    })
  })
  const about = { sid: "s", from: "a", to: "b" }
  const free = availabilityApi.endpoints.getSpaceAvailability
  const subscription = store.dispatch(free.initiate(about))
  await subscription
  await store.dispatch(
    spacesApi.endpoints.addSpaceMembers.initiate({
      sid: "s",
      body: { memberIds: ["linh"] },
    })
  )
  await vi.waitFor(() =>
    expect(
      free
        .select(about)(store.getState())
        .data?.members.map((m) => m.memberId)
    ).toEqual(["an", "linh"])
  )
  subscription.unsubscribe()
})

it("forgets the saved setlist of a show that the reader has been taken out of", async () => {
  const saved = (workspaceId: string) => ({
    savedAt: 1,
    workspaceId,
    showName: "Tình Ca",
    memberId: "me",
    order: [],
  })
  saveLineup("still-in", saved("w"))
  saveLineup("taken-out", saved("w"))
  saveLineup("other-club", saved("w2"))
  stubApi(() => json([{ id: "still-in" }]))
  await store.dispatch(spacesApi.endpoints.listSpaces.initiate("w"))
  await vi.waitFor(() => expect(savedLineup("taken-out")).toBeNull())
  expect(savedLineup("still-in")).not.toBeNull()
  expect(savedLineup("other-club")).not.toBeNull()
  window.localStorage.clear()
})

it("asks again what the reader may do when a show has another date", async () => {
  const requests = stubApi(() => json({}))
  const me = store.dispatch(authApi.endpoints.getMe.initiate())
  await me
  await store.dispatch(
    spacesApi.endpoints.updateSpace.initiate({
      sid: "s",
      body: {} as UpdateSpaceInput,
    })
  )
  const asked = () => requests.filter((r) => r.url.endsWith("/api/me")).length
  await vi.waitFor(() => expect(asked()).toBe(2))
  me.unsubscribe()
})
