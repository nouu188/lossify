import { api } from "@/app/api/base-api"
import { homeApi } from "@/app/api/endpoints/home"
import { rehearsalsApi } from "@/app/api/endpoints/rehearsals"
import { say, withAnswer, withWaiting } from "@/app/api/poll-answers"
import type { InvalidateTag } from "@/app/api/tags"
import type { AppDispatch, RootState } from "@/app/store"
import type {
  AnswerPollInput,
  ChooseAgainInput,
  RehearsalPollDto,
  RehearsalReply,
  SetTimeInput,
  SetTimeResultDto,
  StartPollInput,
  SuggestTimeInput,
  UndoInput,
  UnsetTimeResultDto,
  UpdatePollInput,
  WriterDto,
} from "@/contracts/api"

interface PollOf {
  sid: string
  /** Also the id of its rehearsal, before and after a time is set. */
  id: string
}

/** A poll stands in the show's list, inside its rehearsal and on Home. */
const ofPoll = (sid: string): InvalidateTag[] => [
  { type: "RehearsalPolls", id: sid },
  { type: "Rehearsals", id: sid },
  "Home",
]
/** A rehearsal has another time now, or none: every show says when the reader is needed somewhere else. */
const ofTime = (sid: string): InvalidateTag[] => [
  "RehearsalPolls",
  { type: "Rehearsals", id: sid },
  "Home",
  "SpaceAvailability",
]

export const rehearsalPollsApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** Only those without a rehearsal. Other times for one that is set are in `RehearsalDto.again`. */
    listPolls: build.query<RehearsalPollDto[], string>({
      query: (sid) => ({ url: `spaces/${sid}/rehearsal-polls` }),
      transformResponse: (polls: RehearsalPollDto[]) => polls.map(withWaiting),
      providesTags: (_result, _error, sid) => [
        { type: "RehearsalPolls", id: sid },
      ],
      // As long as the rehearsals under them.
      keepUnusedDataFor: 600,
    }),
    startPoll: build.mutation<
      RehearsalPollDto,
      { sid: string; body: StartPollInput }
    >({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}/rehearsal-polls`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => ofPoll(sid),
    }),
    updatePoll: build.mutation<
      RehearsalPollDto,
      PollOf & { body: UpdatePollInput }
    >({
      query: ({ sid, id, body }) => ({
        url: `spaces/${sid}/rehearsal-polls/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => ofPoll(sid),
    }),
    cancelPoll: build.mutation<void, PollOf>({
      query: ({ sid, id }) => ({
        url: `spaces/${sid}/rehearsal-polls/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, { sid }) => ofPoll(sid),
    }),
    /** Only through `answerTimes`, which shows an answer at once and keeps several in order. */
    sendAnswers: build.mutation<
      RehearsalPollDto,
      PollOf & { memberId: string; body: AnswerPollInput }
    >({
      query: ({ sid, id, memberId, body }) => ({
        url: `spaces/${sid}/rehearsal-polls/${id}/answers/${memberId}`,
        method: "PUT",
        body,
        // It arrives also when the tab is closed right after the tap.
        keepalive: true,
      }),
      invalidatesTags: (_result, _error, { sid }) => ofPoll(sid),
    }),
    /** `isSet`: for a rehearsal that has a time, where only whoever runs it sees the wish. */
    suggestTime: build.mutation<
      RehearsalPollDto,
      PollOf & { isSet: boolean; body: SuggestTimeInput }
    >({
      query: ({ sid, id, isSet, body }) => ({
        url: `spaces/${sid}/${isSet ? "rehearsals" : "rehearsal-polls"}/${id}/times`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => ofPoll(sid),
    }),
    removeTime: build.mutation<void, PollOf & { timeId: string }>({
      query: ({ sid, id, timeId }) => ({
        url: `spaces/${sid}/rehearsal-polls/${id}/times/${timeId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, { sid }) => ofPoll(sid),
    }),
    setTime: build.mutation<SetTimeResultDto, PollOf & { body: SetTimeInput }>({
      query: ({ sid, id, body }) => ({
        url: `spaces/${sid}/rehearsal-polls/${id}/set`,
        method: "POST",
        body,
      }),
      // On a slow connection the question would still stand under the news that its time is set.
      onQueryStarted: async ({ sid, id }, { dispatch, queryFulfilled }) => {
        const result = await queryFulfilled.catch(() => null)
        if (!result) return
        const { rehearsal } = result.data
        dispatch(
          rehearsalPollsApi.util.updateQueryData("listPolls", sid, (polls) =>
            polls.filter((poll) => poll.id !== id)
          )
        )
        dispatch(
          rehearsalsApi.util.updateQueryData("listRehearsals", sid, (list) =>
            [...list.filter((r) => r.id !== id), rehearsal].sort((a, b) =>
              a.startsAt.localeCompare(b.startsAt)
            )
          )
        )
      },
      invalidatesTags: (_result, _error, { sid }) => ofTime(sid),
    }),
    /** The rehearsal stays at the time it has. */
    keepTime: build.mutation<void, PollOf>({
      query: ({ sid, id }) => ({
        url: `spaces/${sid}/rehearsal-polls/${id}/keep`,
        method: "POST",
      }),
      invalidatesTags: (_result, _error, { sid }) => ofPoll(sid),
    }),
    chooseAgain: build.mutation<
      RehearsalPollDto,
      PollOf & { body: ChooseAgainInput }
    >({
      query: ({ sid, id, body }) => ({
        url: `spaces/${sid}/rehearsals/${id}/poll`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => ofPoll(sid),
    }),
    /** Undoes setTime: the question is back with all times and answers, and so is the time from before. */
    unsetTime: build.mutation<UnsetTimeResultDto, PollOf & UndoInput>({
      query: ({ sid, id, undoId }) => ({
        url: `spaces/${sid}/rehearsals/${id}/unset`,
        method: "POST",
        body: { undoId },
      }),
      invalidatesTags: (_result, _error, { sid }) => ofTime(sid),
    }),
  }),
})

export const {
  useListPollsQuery,
  useStartPollMutation,
  useUpdatePollMutation,
  useCancelPollMutation,
  useSuggestTimeMutation,
  useRemoveTimeMutation,
  useSetTimeMutation,
  useKeepTimeMutation,
  useChooseAgainMutation,
  useUnsetTimeMutation,
} = rehearsalPollsApi

export interface TimeAnswer {
  timeId: string
  reply: RehearsalReply | null
}

/**
 * Shows answers at once, everywhere this poll stands, and stores them. When they are refused the lists go back to what they
 * were. `isLast`: nobody has said anything else about this time since, so it may be sent again.
 */
export const answerTimes =
  (
    poll: RehearsalPollDto,
    person: { memberId: string; name: string },
    answers: TimeAnswer[],
    /** null: their own word. */
    setBy: WriterDto | null = null
  ) =>
  async (
    dispatch: AppDispatch,
    getState: () => RootState
  ): Promise<{ error?: unknown; isLast: (timeId: string) => boolean }> => {
    const { id, spaceId: sid } = poll
    const change = (next: (poll: RehearsalPollDto) => RehearsalPollDto) => {
      const inPlace = (poll: RehearsalPollDto) =>
        poll.id === id ? next(poll) : poll
      const inRehearsal = <R extends { again: RehearsalPollDto | null }>(
        r: R
      ): R => (r.again?.id === id ? { ...r, again: next(r.again) } : r)
      dispatch(
        rehearsalPollsApi.util.updateQueryData("listPolls", sid, (polls) =>
          polls.map(inPlace)
        )
      )
      dispatch(
        rehearsalsApi.util.updateQueryData("listRehearsals", sid, (list) =>
          list.map(inRehearsal)
        )
      )
      for (const wid of homeApi.util.selectCachedArgsForQuery(
        getState(),
        "getHome"
      ))
        dispatch(
          homeApi.util.updateQueryData("getHome", wid, (home) => ({
            ...home,
            shows: home.shows.map((show) => ({
              ...show,
              polls: show.polls.map(inPlace),
              nextRehearsals: show.nextRehearsals.map(inRehearsal),
            })),
          }))
        )
    }

    let end = () => {}
    const lines = say(
      poll,
      answers.map(({ timeId, reply }) => ({
        timeId,
        said: { ...person, reply, setBy },
      })),
      new Promise<void>((resolve) => (end = resolve))
    )
    change(withWaiting)
    await lines.earlier
    const result = await dispatch(
      rehearsalPollsApi.endpoints.sendAnswers.initiate(
        { sid, id, memberId: person.memberId, body: { answers } },
        { track: false }
      )
    )
    if ("error" in result) {
      const back = lines.forget()
      change((poll) =>
        back.reduce(
          (shown, { timeId, said }) => withAnswer(shown, timeId, said),
          poll
        )
      )
      end()
      return { error: result.error, isLast: lines.isLast }
    }
    lines.stored()
    end()
    // A list that is on its way may have been read before this was stored.
    void Promise.all(dispatch(api.util.getRunningQueriesThunk())).then(
      lines.forget
    )
    return { isLast: lines.isLast }
  }
