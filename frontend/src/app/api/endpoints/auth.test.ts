import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { authApi } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import type { MeDto } from "@/contracts/api"
import { readDraft, writeDraft } from "@/hooks/use-draft"
import { saveLineup, savedLineup } from "@/lib/stage-memory"
import { json, stubApi } from "@/test/api"

const meOf = (id: string): MeDto => ({
  user: {
    id,
    name: id,
    email: `${id}@lossify.local`,
    avatarUrl: null,
    language: null,
  },
  memberships: [{ workspaceId: "w" }] as MeDto["memberships"],
  invitations: [],
  joinRequests: [],
  canStartClub: true,
})

describe("signing in on a device someone used before", () => {
  let person = ""
  const signIn = async (id: string) => {
    person = id
    await store
      .dispatch(
        authApi.endpoints.devLogin.initiate({
          email: `${id}@lossify.local`,
          code: "code",
        })
      )
      .unwrap()
  }

  beforeEach(async () => {
    stubApi(() => json(meOf(person)))
    await signIn("tam")
    writeDraft("song", "Diễm Xưa")
    saveLineup("show", {
      savedAt: 1,
      workspaceId: "w",
      showName: "Acoustic Night",
      memberId: "tam",
      order: [],
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it("keeps drafts and saved lineups for the same person", async () => {
    await signIn("tam")
    expect(readDraft("song")).toBe("Diễm Xưa")
    expect(savedLineup("show")).not.toBeNull()
  })

  it("removes the saved lineups of a club that has removed the reader", async () => {
    saveLineup("elsewhere", {
      savedAt: 1,
      workspaceId: "left",
      showName: "Tình Ca",
      memberId: "tam-2",
      order: [],
    })
    await store.dispatch(
      authApi.endpoints.getMe.initiate(undefined, { forceRefetch: true })
    )
    await vi.waitFor(() => expect(savedLineup("elsewhere")).toBeNull())
    expect(savedLineup("show")).not.toBeNull()
  })

  it("removes them when another person signs in", async () => {
    await signIn("minh")
    expect(readDraft("song")).toBeNull()
    expect(savedLineup("show")).toBeNull()
  })

  it("never uses an answer index.html asked for before", async () => {
    window.__early = {
      "/api/me": Promise.resolve(new Response(null, { status: 401 })),
    }
    await signIn("tam")
    expect(window.__early).toBeUndefined()
  })
})
