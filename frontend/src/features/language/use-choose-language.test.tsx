import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, expect, it, vi } from "vitest"

import { store } from "@/app/store"
import { Toaster } from "@/components/ui/toast"
import { useChooseLanguage } from "@/features/language/use-choose-language"
import { stubApi } from "@/test/api"

const { switchLanguage } = vi.hoisted(() => ({
  switchLanguage: vi.fn<(language: string) => Promise<void>>(),
}))
vi.mock("@/texts", async (original) => ({
  ...(await original<object>()),
  switchLanguage,
}))

function Switch() {
  const choose = useChooseLanguage()
  return <button onClick={() => void choose("vi")}>Tiếng Việt</button>
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

it("without a connection keeps the page, and tries the same again", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  stubApi(() => new Response(null, { status: 401 }))
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  switchLanguage.mockRejectedValueOnce(new Error("no signal"))
  switchLanguage.mockResolvedValueOnce()
  render(
    <Provider store={store}>
      <Switch />
      <Toaster />
    </Provider>
  )
  fireEvent.click(screen.getByRole("button", { name: "Tiếng Việt" }))
  await screen.findByText(
    "Couldn't change the language. Check your connection and try again."
  )
  expect(localStorage.getItem("Lossify.lang")).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  await vi.waitFor(() =>
    expect(localStorage.getItem("Lossify.lang")).toBe("vi")
  )
  expect(switchLanguage).toHaveBeenCalledTimes(2)
})
