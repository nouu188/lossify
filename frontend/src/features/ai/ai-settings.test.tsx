import { act, cleanup, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import type { AiStatusDto } from "@/contracts/ai"
import { ClubAiSettings } from "@/features/ai/ai-settings"
import { json, stubApi } from "@/test/api"

const open = (status: Pick<AiStatusDto, "configured" | "enabled">) => {
  stubApi((request) =>
    json(
      request.url.endsWith("/me")
        ? { user: {}, memberships: [{ workspaceId: "w", role: "admin" }] }
        : request.url.endsWith("/ai")
          ? { ...status, consentedAt: null, excluded: false }
          : []
    )
  )
  render(
    <Provider store={store}>
      <MemoryRouter>
        <ClubAiSettings />
      </MemoryRouter>
    </Provider>
  )
  return screen.findByRole("heading", { name: "Lossify AI" })
}

afterEach(() => {
  cleanup()
  act(() => void store.dispatch(api.util.resetApiState()))
  vi.unstubAllGlobals()
})

describe("ClubAiSettings", () => {
  it("says who can help a club that may not use it, and shows no switch without effect", async () => {
    await open({ configured: false, enabled: false })
    expect(screen.getByText(/the person who runs this server/i)).toBeVisible()
    expect(screen.queryByRole("switch")).toBeNull()
  })

  it("still lets it be switched off when the permission is gone", async () => {
    await open({ configured: false, enabled: true })
    expect(screen.getByRole("switch")).toBeChecked()
  })

  it("has the switch and nothing about the server where it can be used", async () => {
    await open({ configured: true, enabled: false })
    expect(screen.getByRole("switch")).not.toBeChecked()
    expect(screen.queryByText(/the person who runs this server/i)).toBeNull()
  })
})
