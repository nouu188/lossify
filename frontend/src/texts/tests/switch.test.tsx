import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { StrictMode, useState } from "react"
import { Provider } from "react-redux"
import { createMemoryRouter, Link, RouterProvider } from "react-router-dom"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi as vitest,
} from "vitest"

import { api } from "@/app/api/base-api"
import { authApi } from "@/app/api/endpoints/auth"
import { clubApi } from "@/app/api/endpoints/club"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { store } from "@/app/store"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { FieldError } from "@/components/states/field-error"
import { ThemeProvider } from "@/components/theme-provider"
import type { AuthConfigDto, MeDto } from "@/contracts/api"
import { why } from "@/contracts/problems"
import { KeepLanguage } from "@/features/language/keep-language"
import { PublicLayout } from "@/layouts/public-layout"
import { problemMessage } from "@/lib/problem"
import LoginPage from "@/pages/public/login-page"
import { StartForm } from "@/pages/start/start-form"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"

const me = (language: "vi" | "en" | null): MeDto => ({
  user: {
    id: "u1",
    name: "Hà Thu",
    email: "a@b.vn",
    avatarUrl: null,
    language,
  },
  memberships: [],
  invitations: [],
  joinRequests: [],
  canStartClub: true,
})

function open(element: React.ReactNode, path = "/login") {
  let inAccount: "vi" | "en" | null = null
  let isSignedIn = false
  const requests = stubApi(async (request) => {
    const { pathname } = new URL(request.url)
    if (pathname === "/api/auth/config")
      return json({
        googleClientId: null,
        devLogin: true,
        clubSignUp: true,
        privacyContact: null,
      } satisfies AuthConfigDto)
    if (request.method === "PATCH") {
      inAccount = ((await request.clone().json()) as { language: "vi" })
        .language
      return new Response(null, { status: 204 })
    }
    return isSignedIn
      ? json(me(inAccount))
      : json({ status: 401, code: "auth/session-expired" }, 401)
  })
  const router = createMemoryRouter(
    [{ element: <PublicLayout />, children: [{ path: "*", element }] }],
    { initialEntries: [path] }
  )
  render(
    <StrictMode>
      <Provider store={store}>
        <KeepLanguage />
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </Provider>
    </StrictMode>
  )
  const signIn = (language: "vi" | "en" | null) => {
    inAccount = language
    isSignedIn = true
    act(() => {
      void store.dispatch(
        authApi.util.upsertQueryData("getMe", undefined, me(language))
      )
    })
  }
  return { requests, signIn, account: () => inAccount }
}
const choose = (name: string) =>
  fireEvent.click(screen.getByRole("radio", { name }))
const lang = () => document.documentElement.lang

beforeEach(() => inVietnamese())
afterEach(() => {
  cleanup()
  act(() => void store.dispatch(api.util.resetApiState()))
  vitest.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

describe("the switch before sign-in", () => {
  it("changes every word of the page, its title and its language, and keeps what is typed and where the keyboard is", async () => {
    open(<LoginPage />)
    const code = await screen.findByLabelText("Mã của người phát triển")
    fireEvent.change(code, { target: { value: "typed" } })
    expect(
      screen.getByRole("heading", { name: "Chuẩn bị cho đêm diễn" })
    ).toBeVisible()
    expect(document.title).toBe("Đăng nhập · Lossify")

    const english = screen.getByRole("radio", { name: "English" })
    english.focus()
    choose("English")
    await screen.findByRole("heading", { name: "Get the show ready" })
    expect(document.title).toBe("Sign in · Lossify")
    expect(lang()).toBe("en")
    // The same field, not a new one that looks like it.
    expect(screen.getByLabelText("Developer code")).toBe(code)
    expect(code).toHaveValue("typed")
    expect(document.activeElement).toBe(english)
    expect(localStorage.getItem("Lossify.lang")).toBe("en")
  })

  it("puts the link where each language wants it", async () => {
    open(<LoginPage />)
    const link = await screen.findByRole("link", { name: "tạo câu lạc bộ mới" })
    expect(link).toHaveAttribute("href", "/start")
    expect(link.closest("p")).toHaveTextContent(
      "Lần đầu dùng Lossify? Mở link mời của câu lạc bộ, hoặc tạo câu lạc bộ mới."
    )
    choose("English")
    const same = await screen.findByRole("link", { name: "start a new club" })
    expect(same.closest("p")).toHaveTextContent(
      "New here? Open the invite link from your club admin, or start a new club."
    )
  })

  it("names both languages in their own words, and says so to a screen reader", () => {
    open(<LoginPage />)
    expect(
      screen.getByRole("radiogroup", { name: "Ngôn ngữ" })
    ).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "Tiếng Việt" })).toBeChecked()
    expect(screen.getByRole("radio", { name: "English" })).toHaveAttribute(
      "lang",
      "en"
    )
  })
})

describe("the choice and the person", () => {
  it("takes a choice made before signing in into the account", async () => {
    const { signIn, account } = open(<p />)
    choose("English")
    await waitFor(() => expect(lang()).toBe("en"))
    signIn("vi")
    await waitFor(() => expect(account()).toBe("en"))
    expect(lang()).toBe("en")
  })

  it("brings the account's choice to a new device", async () => {
    const { signIn, requests } = open(<p />)
    signIn("en")
    await waitFor(() => expect(lang()).toBe("en"))
    expect(localStorage.getItem("Lossify.lang")).toBe("en")
    expect(requests.filter((r) => r.method === "PATCH")).toEqual([])
  })

  it("puts nothing into the account of somebody who never chose", async () => {
    // Somebody else used this computer in English.
    localStorage.setItem("Lossify.lang", "en")
    const { signIn, requests } = open(<p />)
    signIn(null)
    await act(() => Promise.resolve())
    expect(requests.filter((r) => r.method === "PATCH")).toEqual([])
  })

  it("saves at once for somebody who is signed in", async () => {
    const { signIn, account } = open(<p />)
    signIn("vi")
    choose("English")
    await waitFor(() => expect(account()).toBe("en"))
    expect(sessionStorage.getItem("Lossify.lang.new")).toBeNull()
  })
})

describe("what the server writes and keeps", () => {
  it("is asked for in the language on the screen: the first section, the first parts", async () => {
    const { requests } = open(<p />)
    const languages = async () => {
      requests.length = 0
      const body = { name: "Đêm nhạc", timezone: "Asia/Ho_Chi_Minh" }
      const show = { name: "Đêm nhạc", eventAt: "2027-01-12T12:30:00Z" }
      await act(async () => {
        await store.dispatch(clubApi.endpoints.startClub.initiate(body))
        await store.dispatch(
          spacesApi.endpoints.createSpace.initiate({
            wid: "w1",
            body: { ...show, venue: "", description: "" },
          })
        )
      })
      return Promise.all(
        requests
          .filter((request) => request.method === "POST")
          .map(
            async (request) =>
              ((await request.clone().json()) as { language: string }).language
          )
      )
    }
    expect(await languages()).toEqual(["vi", "vi"])
    choose("English")
    await waitFor(() => expect(lang()).toBe("en"))
    expect(await languages()).toEqual(["en", "en"])
  })
})

describe("messages under a field", () => {
  it("follow the switch, whoever wrote them", async () => {
    open(
      <>
        <FieldError message={why("field/missing", { field: "club-name" })} />
        <FieldError
          message={why("field/too-long", { field: "venue", max: 1200 })}
        />
        <FieldError message={'{"reason":"from/a-newer-server"}'} />
      </>
    )
    expect(screen.getByText("Nhập tên câu lạc bộ")).toBeVisible()
    expect(screen.getByText("Địa điểm dài tối đa 1.200 ký tự")).toBeVisible()
    expect(screen.getByText("Kiểm tra lại ô này")).toBeVisible()
    choose("English")
    await screen.findByText("Enter a club name")
    expect(
      screen.getByText("The venue can be up to 1200 characters")
    ).toBeVisible()
  })

  it("come from the shared schema and stay under the field while the language changes", async () => {
    const startClub = vitest.fn()
    open(<StartForm email="a@b.vn" startClub={startClub} started={false} />)
    const field = await screen.findByLabelText("Tên câu lạc bộ")
    fireEvent.change(field, { target: { value: "x" } })
    fireEvent.change(field, { target: { value: "" } })
    fireEvent.submit(field.closest("form")!)
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription("Nhập tên câu lạc bộ")
    )
    choose("English")
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription("Enter a club name")
    )
    expect(startClub).not.toHaveBeenCalled()
  })
})

describe("a refusal of the server", () => {
  const refused = (problem: object) => ({
    status: 409,
    offline: false,
    problem: { status: 409, code: "limit/reached", ...problem },
  })
  const detail = "A club can have up to 1200 people. Remove someone first."

  it("is said in the reader's language, with the values of the server", () => {
    expect(
      problemMessage(
        refused({ detail, reason: "club/max-people", values: { max: 1200 } }),
        "x"
      )
    ).toBe(
      "Một câu lạc bộ có tối đa 1.200 người. Đưa những người đã nghỉ ra khỏi câu lạc bộ rồi thử lại."
    )
  })

  it("shows no English sentence when it has no reason, or one from a newer server", () => {
    const fallback = "Chưa lưu được. Thử lại."
    expect(problemMessage(refused({ detail }), fallback)).toBe(fallback)
    expect(
      problemMessage(refused({ detail, reason: "club/tomorrow" }), fallback)
    ).toBe(fallback)
  })
})

function Dialog() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <Link to="/x">x</Link>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="?"
        confirmLabel="Xóa"
        typeToConfirm="Đêm mở màn"
        onConfirm={() => undefined}
      />
    </>
  )
}

describe("a bold name inside a sentence", () => {
  it("stands in the middle of a whole sentence", () => {
    open(<Dialog />)
    const label = screen.getByText("Đêm mở màn").closest("label")
    expect(label).toHaveTextContent("Nhập Đêm mở màn để xác nhận")
    expect(screen.getByRole("button", { name: "Hủy" })).toBeInTheDocument()
  })
})
