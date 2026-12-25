import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { Provider } from "react-redux"
import { afterEach, expect, it, vi } from "vitest"

import { authApi } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import type { MeDto } from "@/contracts/api"
import { FindSong } from "@/pages/show/ideas/add-song-find"
import { json, stubApi } from "@/test/api"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function Page() {
  const [query, setQuery] = useState("")
  return (
    <FindSong
      spaceId="s"
      query={query}
      onQueryChange={setQuery}
      added={null}
      onChoose={vi.fn()}
    />
  )
}

it("searches once for a name typed word by word, and says so when the catalogue is busy", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const requests = stubApi((request) =>
    json(
      request.url.includes("/songs/search")
        ? { club: [], catalog: [], catalogAvailable: false }
        : []
    )
  )
  const me = {
    user: { id: "u", name: "Tam", email: "t@t", avatarUrl: null },
    memberships: [{ workspaceId: "w" }],
  }
  await store.dispatch(
    authApi.util.upsertQueryData("getMe", undefined, me as unknown as MeDto)
  )
  render(
    <Provider store={store}>
      <Page />
    </Provider>
  )
  for (const typed of ["đừng", "đừng làm", "đừng làm trái tim"]) {
    fireEvent.change(screen.getByRole("combobox"), { target: { value: typed } })
    // The pause people make between two words.
    await act(() => vi.advanceTimersByTimeAsync(400))
  }
  expect(
    await screen.findByText("Couldn't search online. Try again in a minute.")
  ).toBeInTheDocument()
  expect(
    requests.filter((request) => request.url.includes("/songs/search"))
  ).toHaveLength(1)
})
