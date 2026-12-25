import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { api } from "@/app/api/base-api"
import {
  rehearsalPollsApi,
  useListPollsQuery,
} from "@/app/api/endpoints/rehearsal-polls"
import { authApi } from "@/app/api/endpoints/auth"
import { store } from "@/app/store"
import { TimesQuestion } from "@/components/shared/times-question"
import { Toaster } from "@/components/ui/toast"
import type { MeDto, PollTimeDto, RehearsalPollDto } from "@/contracts/api"
import { DAY, HOUR, type Interval } from "@/contracts/logic"
import { NOW } from "@/lib/overview.fixture"
import { aPoll, aPollTime, says } from "@/lib/polls.fixture"
import { json, stubApi } from "@/test/api"
import { inVietnamese } from "@/test/languages"

const ME = {
  user: { id: "u", name: "me" },
  memberships: [{ workspaceId: "w", memberId: "me", role: "member" }],
} as unknown as MeDto
let onServer: RehearsalPollDto
let refuses: boolean
let sent: { timeId: string; reply: string | null }[][]
const onSet = vi.fn<(time: PollTimeDto) => void>()

function Question({ freeTime = null }: { freeTime?: Interval[] | null }) {
  const { data } = useListPollsQuery("s")
  return data ? (
    <TimesQuestion poll={data[0]} freeTime={freeTime} onSet={onSet} />
  ) : null
}
const open = async (poll: RehearsalPollDto, freeTime?: Interval[]) => {
  onServer = poll
  const page = render(
    <Provider store={store}>
      <Question freeTime={freeTime} />
      <Toaster />
    </Provider>
  )
  await screen.findAllByRole("listitem")
  return page
}
const line = (i: number) => within(screen.getAllByRole("listitem")[i])
/** What it says goes out with the next frame. */
const saysSoon = (i: number, ...answers: string[]) =>
  waitFor(() => expect(pressed(i)).toEqual(answers))
const pressed = (i: number) =>
  line(i)
    .queryAllByRole("button", { pressed: true })
    .map((button) => button.textContent)
/** 18:00 to 22:00 in the club. */
const freeOn = (day: number) => ({
  start: NOW + day * DAY + 9 * HOUR,
  end: NOW + day * DAY + 13 * HOUR,
})

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
  store.dispatch(api.util.resetApiState())
  sent = []
  refuses = false
  onSet.mockClear()
  stubApi(async (request) => {
    if (request.url.endsWith("/api/me")) return json(ME)
    if (request.method === "GET") return json([onServer])
    const { answers } = await request.json()
    sent.push(answers)
    if (refuses)
      return json({ status: 403, code: "forbidden", title: "No" }, 403)
    for (const { timeId, reply } of answers)
      onServer = {
        ...onServer,
        times: onServer.times.map((time) =>
          time.id === timeId
            ? aPollTime(
                Number(timeId.slice(1)),
                [
                  ...time.answers.filter((a) => a.memberId !== "me"),
                  ...(reply ? [says("me", reply)] : []),
                ],
                { canSet: time.canSet }
              )
            : time
        ),
      }
    return json(onServer)
  })
  await store.dispatch(authApi.util.upsertQueryData("getMe", undefined, ME))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("asks about every time, chooses nothing beforehand and takes no focus", async () => {
  await open(aPoll([aPollTime(5), aPollTime(6)]))
  expect(screen.getAllByRole("listitem")).toHaveLength(2)
  expect(pressed(0)).toEqual([])
  expect(line(0).getByRole("button", { name: "Can come" })).toBeInTheDocument()
  expect(document.body).toHaveFocus()
})

it("answers with one tap, at once, and the same tap takes it back", async () => {
  await open(aPoll([aPollTime(5), aPollTime(6)]))
  const can = line(0).getByRole("button", { name: "Can come" })
  fireEvent.click(can)
  await saysSoon(0, "Can come")
  await waitFor(() => expect(sent).toEqual([[{ timeId: "t5", reply: "yes" }]]))
  // Nothing folds under the finger: the other one is still open.
  fireEvent.click(can)
  await saysSoon(0)
  await waitFor(() => expect(sent[1]).toEqual([{ timeId: "t5", reply: null }]))
})

it("goes back and says so when an answer is refused", async () => {
  refuses = true
  await open(aPoll([aPollTime(5)]))
  fireEvent.click(line(0).getByRole("button", { name: "Late" }))
  await saysSoon(0, "Late")
  await saysSoon(0)
  expect(await screen.findByRole("dialog")).toBeInTheDocument()
})

it("stays open for this visit, and is folded up on the next one", async () => {
  const page = await open(aPoll([aPollTime(5)]))
  fireEvent.click(line(0).getByRole("button", { name: "Can't come" }))
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(screen.getByText("When can you come?")).toBeInTheDocument()

  page.unmount()
  await open(onServer)
  expect(screen.queryByText("When can you come?")).toBeNull()
  expect(line(0).getByText("You can't come.")).toBeInTheDocument()

  fireEvent.click(screen.getByRole("button", { name: /^Change/ }))
  expect(pressed(0)).toEqual(["Can't come"])
  // The button is gone, so the keyboard goes on from the question.
  expect(document.activeElement).toHaveTextContent("When can you come?")
})

it("is a question again when somebody adds a time", async () => {
  await open(aPoll([aPollTime(5, [says("me", "yes")])]))
  expect(screen.queryByText("When can you come?")).toBeNull()
  onServer = aPoll([...onServer.times, aPollTime(6)])
  await act(() =>
    store.dispatch(
      rehearsalPollsApi.endpoints.listPolls.initiate("s", {
        forceRefetch: true,
      })
    )
  )
  expect(await screen.findByText("When can you come?")).toBeVisible()
  expect(pressed(0)).toEqual(["Can come"])
})

it("puts a time that somebody adds at the end until the next visit", async () => {
  const page = await open(aPoll([aPollTime(6), aPollTime(8)]))
  onServer = aPoll([aPollTime(5), aPollTime(6), aPollTime(8)])
  await act(() =>
    store.dispatch(
      rehearsalPollsApi.endpoints.listPolls.initiate("s", {
        forceRefetch: true,
      })
    )
  )
  await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(3))
  const days = () =>
    screen
      .getAllByRole("listitem")
      .map((time) => time.textContent?.match(/\d+ Dec/)?.[0])
  expect(days()).toEqual(["29 Dec", "31 Dec", "28 Dec"])
  page.unmount()
  await open(onServer)
  expect(days()).toEqual(["28 Dec", "29 Dec", "31 Dec"])
})

it("says why it asks again when the rehearsal got longer", async () => {
  await open(aPoll([aPollTime(5)], { minutes: 180, minutesBefore: 120 }))
  expect(
    screen.getByText(/longer now, 3\sh instead of 2\sh, so you're asked again/)
  ).toBeVisible()
})

it("answers from free time, never says no by itself, and offers the rest only then", async () => {
  await open(aPoll([aPollTime(5), aPollTime(6), aPollTime(7)]), [freeOn(5)])
  expect(screen.queryByRole("button", { name: /The other/ })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: /free time/ }))
  await saysSoon(0, "Can come")
  expect(pressed(1)).toEqual([])
  await waitFor(() => expect(sent).toEqual([[{ timeId: "t5", reply: "yes" }]]))
  // Nothing to press in the same place: the second tap of a quick hand would have said no to the rest.
  expect(screen.getByText(/1\stime answered/)).toHaveFocus()
  const rest = screen.getByRole("button", { name: /The other/ })
  const [firstTime] = screen.getAllByRole("listitem")
  expect(firstTime.compareDocumentPosition(rest)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING
  )

  rest.focus()
  fireEvent.click(rest)
  await waitFor(() =>
    expect(sent[1]).toEqual([
      { timeId: "t6", reply: "no" },
      { timeId: "t7", reply: "no" },
    ])
  )
  expect(screen.queryByRole("button", { name: /The other/ })).toBeNull()
  expect(screen.getByText("All times answered")).toHaveFocus()

  // One of them is taken back: it can be used again.
  fireEvent.click(line(0).getByRole("button", { name: "Can come" }))
  expect(
    await screen.findByRole("button", { name: /free time/ })
  ).toBeInTheDocument()
})

it("does not offer free time that answers nothing", async () => {
  await open(aPoll([aPollTime(5)]), [freeOn(9)])
  expect(screen.queryByRole("button", { name: /free time/ })).toBeNull()
})

it("lets the reader set only what the server allows", async () => {
  await open(
    aPoll([
      aPollTime(5, [says("me", "yes")], { canSet: true }),
      aPollTime(6, [says("me", "no")]),
    ])
  )
  expect(line(1).queryByRole("button", { name: "Set this time" })).toBeNull()
  fireEvent.click(line(0).getByRole("button", { name: "Set this time" }))
  expect(onSet).toHaveBeenCalledWith(expect.objectContaining({ id: "t5" }))
})

it("only shows the times to somebody who is not needed", async () => {
  await open(
    aPoll([{ ...aPollTime(5), counts: null }], { calledMemberIds: ["an"] })
  )
  expect(screen.getByRole("listitem")).toHaveTextContent("Mon 28 Dec")
  expect(screen.queryAllByRole("button")).toEqual([])
})

it("speaks Vietnamese", async () => {
  await inVietnamese()
  await open(aPoll([aPollTime(5, [says("an", "yes", "Minh An")])]))
  expect(screen.getByText("Giờ nào bạn đến được?")).toBeInTheDocument()
  expect(line(0).getByText(/^Minh An đến được/)).toBeInTheDocument()
  expect(line(0).getByRole("button", { name: "Không đến được" })).toBeVisible()
})
