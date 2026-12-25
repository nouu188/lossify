import { cleanup, render, screen, within } from "@testing-library/react"
import { Provider } from "react-redux"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import PrivacyPage from "@/pages/public/privacy-page"
import { json, stubApi } from "@/test/api"

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const companies = () => {
  stubApi(() => json({ privacyContact: null }))
  const router = createMemoryRouter([{ path: "/", element: <PrivacyPage /> }])
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  const heading = screen.getByRole("heading", { name: "Other companies" })
  return within(heading.closest("section")!)
    .getAllByRole("listitem")
    .map((one) => one.textContent)
}
const namesOf = (lines: (string | null)[]) =>
  lines.map((line) => line!.split(/[ ,:]/)[0])

it("names nobody who is not there on a server of its own", () => {
  expect(namesOf(companies())).toEqual(["Google", "YouTube", "Anthropic"])
})

it("names whoever runs it online, with the places that are set", () => {
  vi.stubEnv("VITE_HOSTED", "online")
  vi.stubEnv("VITE_DATA_REGION", "aws-ap-northeast-1")
  const lines = companies()
  expect(namesOf(lines).slice(0, 4)).toEqual([
    "Vercel",
    "Render",
    "Turso",
    "Vercel",
  ])
  expect(lines[1]).toContain("in Singapore.")
  expect(lines[2]).toContain("in Tokyo, Japan.")
  expect(lines[2]).toContain("backstage pictures")
})

it("says no place that nobody has set, or that it does not know", () => {
  vi.stubEnv("VITE_HOSTED", "online")
  vi.stubEnv("VITE_DATA_REGION", "aws-somewhere-9")
  vi.stubEnv("VITE_SERVER_REGION", "frankfurt")
  const lines = companies()
  expect(lines[1]).toContain("Render runs the server in Frankfurt, Germany.")
  expect(lines[2]).toMatch(/^Turso keeps the database\. /)
})
