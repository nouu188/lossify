import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { GoogleButton } from "@/pages/public/google-button"
import { inVietnamese } from "@/test/languages"

const script = () =>
  document.head.querySelector<HTMLScriptElement>(
    'script[src^="https://accounts.google.com"]'
  )

afterEach(() => {
  cleanup()
  delete window.google
})

it("says when Google's script is blocked, and tries again", async () => {
  render(<GoogleButton clientId="club" onCredential={vi.fn()} />)
  fireEvent.error(script()!)
  await screen.findByRole("alert")
  expect(script()).toBeNull()

  const renderButton = vi.fn()
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  window.google = { accounts: { id: { initialize: vi.fn(), renderButton } } }
  fireEvent.load(script()!)
  await waitFor(() => expect(renderButton).toHaveBeenCalledOnce())
  expect(screen.queryByRole("alert")).toBeNull()
})

it("draws Google's button again in the language somebody switches to", async () => {
  const initialize = vi.fn()
  const renderButton = vi.fn((holder: HTMLElement) =>
    holder.append(document.createElement("iframe"))
  )
  window.google = { accounts: { id: { initialize, renderButton } } }
  const { container } = render(
    <GoogleButton clientId="club" onCredential={vi.fn()} />
  )
  const inLanguage = (locale: string) =>
    expect(renderButton).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ locale })
    )
  await waitFor(() => inLanguage("en"))
  inVietnamese()
  inLanguage("vi")
  expect(container.querySelectorAll("iframe")).toHaveLength(1)
  expect(initialize).toHaveBeenCalledOnce()
})
