import { cleanup, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import { store } from "@/app/store"
import { ThemeProvider } from "@/components/theme-provider"
import { AppHeader } from "@/layouts/app-header"
import { json, stubApi } from "@/test/api"

afterEach(() => {
  cleanup()
  store.dispatch(api.util.resetApiState())
  vi.unstubAllGlobals()
})

it("calls the button with somebody's picture by their name, as the bar on a computer does", async () => {
  stubApi(() =>
    json({
      user: { id: "u", name: "Minh An", email: "an@x.org", avatarUrl: null },
      memberships: [],
      invitations: [],
    })
  )
  render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter>
          <AppHeader onSearch={() => undefined} />
        </MemoryRouter>
      </ThemeProvider>
    </Provider>
  )
  const button = await screen.findByRole("button", {
    name: "Minh An, your account",
  })
  expect(button).toHaveTextContent("MA")
})
