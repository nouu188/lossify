import type {
  CreateRehearsalInput,
  RehearsalDto,
  RehearsalReply,
  RehearsalWriteResultDto,
  ReplyRehearsalInput,
  SetReplyResultDto,
  UpdateRehearsalInput,
} from "@/contracts/api"
import { api, type ApiError } from "@/app/api/base-api"
import { homeApi } from "@/app/api/endpoints/home"
import { turns } from "@/app/api/waiting-lines"
import {
  replyIn,
  waitFor,
  withReply,
  withWaitingReplies,
  type Reply,
} from "@/app/api/waiting-replies"
import type { AppDispatch, RootState } from "@/app/store"

export type { Reply } from "@/app/api/waiting-replies"
/** A rehearsal as the page shows it: what an answer is for. */
export type ShownRehearsal = Pick<
  RehearsalDto,
  "id" | "spaceId" | "startsAt" | "endsAt" | "location"
>
/** Goes with every answer. The server refuses it when the rehearsal has moved since. */
export const asShown = ({ startsAt, endsAt, location }: ShownRehearsal) => ({
  startsAt,
  endsAt,
  location,
})
interface ReplyOf {
  sid: string
  rehearsalId: string
  memberId: string
}

/**
 * Shows an answer before the server has it, in the show and on Home. Afterwards the server's own copy counts, or the one
 * from before.
 */
const showReplyAtOnce =
  (
    { sid, rehearsalId, memberId }: ReplyOf,
    { reply, isOwn }: { reply: Reply; isOwn: boolean },
    saved: Promise<RehearsalDto>
  ) =>
  async (dispatch: AppDispatch, getState: () => RootState): Promise<void> => {
    const list = () =>
      rehearsalsApi.endpoints.listRehearsals.select(sid)(getState())
    const show = (change: (r: RehearsalDto) => RehearsalDto) => {
      const changed = (rows: RehearsalDto[]) =>
        rows.map((r) => (r.id === rehearsalId ? change(r) : r))
      dispatch(
        rehearsalsApi.util.updateQueryData("listRehearsals", sid, changed)
      )
      if (!isOwn) return
      const homes = homeApi.util.selectCachedArgsForQuery(getState(), "getHome")
      for (const wid of homes)
        dispatch(
          homeApi.util.updateQueryData("getHome", wid, (home) => {
            for (const s of home.shows)
              if (s.space.id === sid)
                s.nextRehearsals = changed(s.nextRehearsals)
          })
        )
    }
    const before = list().data?.find((r) => r.id === rehearsalId)
    const line = waitFor(rehearsalId, memberId, { reply, isOwn })
    show((r) => withReply(r, memberId, { reply, isOwn }))
    const result = await saved.catch(() => null)
    // A later answer for the same person is on its way and says the rest.
    if (!line.end(result)) return
    if (result || before)
      show((r) => ({
        ...withReply(r, memberId, {
          reply: replyIn(result ?? before, memberId),
          isOwn: false,
        }),
        ...(isOwn && {
          canSuggestTime: (result ?? before)?.canSuggestTime ?? false,
        }),
      }))
    // Refused, or a list was being read that may be older than this answer.
    if (!result || list().isLoading)
      dispatch(
        api.util.invalidateTags([{ type: "Rehearsals", id: sid }, "Home"])
      )
  }

/** The answers of one person to one rehearsal go to the server in the order in which they were given. */
const inTurn = turns()

export const rehearsalsApi = api.injectEndpoints({
  endpoints: (build) => ({
    listRehearsals: build.query<RehearsalDto[], string>({
      query: (sid) => ({ url: `spaces/${sid}/rehearsals` }),
      transformResponse: (rows: RehearsalDto[], meta) =>
        rows.map((r) => withWaitingReplies(r, meta?.askedAt)),
      providesTags: (_result, _error, sid) => [{ type: "Rehearsals", id: sid }],
    }),
    createRehearsal: build.mutation<
      RehearsalWriteResultDto,
      { sid: string; body: CreateRehearsalInput }
    >({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}/rehearsals`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => [
        { type: "Rehearsals", id: sid },
        "RehearsalPolls",
        "Home",
        "SpaceAvailability",
      ],
    }),
    updateRehearsal: build.mutation<
      RehearsalWriteResultDto,
      { sid: string; rehearsalId: string; body: UpdateRehearsalInput }
    >({
      query: ({ sid, rehearsalId, body }) => ({
        url: `spaces/${sid}/rehearsals/${rehearsalId}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => [
        { type: "Rehearsals", id: sid },
        "RehearsalPolls",
        "Home",
        "SpaceAvailability",
      ],
    }),
    /** The caller's answer: coming, late or not coming. */
    replyRehearsal: build.mutation<
      RehearsalDto,
      {
        rehearsal: ShownRehearsal
        memberId: string
        reply: RehearsalReply
        note: string
      }
    >({
      queryFn: ({ rehearsal, reply, note }, _api, _extra, ask) =>
        inTurn(
          rehearsal.id,
          () =>
            ask({
              url: `spaces/${rehearsal.spaceId}/rehearsals/${rehearsal.id}/me`,
              method: "PUT",
              body: { reply, note, ...asShown(rehearsal) },
            }) as PromiseLike<{ data: RehearsalDto } | { error: ApiError }>
        ),
      onQueryStarted: (
        { rehearsal, memberId, reply, note },
        { dispatch, queryFulfilled }
      ) =>
        dispatch(
          showReplyAtOnce(
            { sid: rehearsal.spaceId, rehearsalId: rehearsal.id, memberId },
            { reply: { memberId, reply, note, setBy: null }, isOwn: true },
            queryFulfilled.then(({ data }) => data)
          )
        ),
      invalidatesTags: (_result, _error, { rehearsal }) => [
        { type: "Rehearsals", id: rehearsal.spaceId },
        "Home",
      ],
    }),
    /** The caller's own words go, the answer stays. */
    deleteReplyNote: build.mutation<
      RehearsalDto,
      Pick<RehearsalDto, "id" | "spaceId">
    >({
      query: ({ id, spaceId }) => ({
        url: `spaces/${spaceId}/rehearsals/${id}/me/note`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, { spaceId }) => [
        { type: "Rehearsals", id: spaceId },
        "Home",
      ],
    }),
    /** An answer that somebody gave by voice, written down by a show admin. `shown` is what the list says meanwhile. */
    setReply: build.mutation<
      SetReplyResultDto,
      ReplyOf & { body: ReplyRehearsalInput; shown: Reply }
    >({
      query: ({ sid, rehearsalId, memberId, body }) => ({
        url: `spaces/${sid}/rehearsals/${rehearsalId}/replies/${memberId}`,
        method: "PUT",
        body,
      }),
      onQueryStarted: ({ shown, ...of }, { dispatch, queryFulfilled }) =>
        dispatch(
          showReplyAtOnce(
            of,
            { reply: shown, isOwn: false },
            queryFulfilled.then(({ data }) => data.rehearsal)
          )
        ),
      invalidatesTags: ["Home"],
    }),
    /** Undoes setReply, with the person's own words. `shown` is the answer from before. */
    restoreReply: build.mutation<
      RehearsalDto,
      ReplyOf & { undoId: string; shown: Reply }
    >({
      query: ({ sid, rehearsalId, memberId, undoId }) => ({
        url: `spaces/${sid}/rehearsals/${rehearsalId}/replies/${memberId}/restore`,
        method: "POST",
        body: { undoId },
      }),
      onQueryStarted: ({ shown, ...of }, { dispatch, queryFulfilled }) =>
        dispatch(
          showReplyAtOnce(
            of,
            { reply: shown, isOwn: false },
            queryFulfilled.then(({ data }) => data)
          )
        ),
      invalidatesTags: ["Home"],
    }),
    deleteRehearsal: build.mutation<void, { sid: string; rehearsalId: string }>(
      {
        query: ({ sid, rehearsalId }) => ({
          url: `spaces/${sid}/rehearsals/${rehearsalId}`,
          method: "DELETE",
        }),
        invalidatesTags: (_result, _error, { sid }) => [
          { type: "Rehearsals", id: sid },
          "RehearsalPolls",
          "Home",
          "SpaceAvailability",
        ],
      }
    ),
  }),
})

export const {
  useListRehearsalsQuery,
  useCreateRehearsalMutation,
  useUpdateRehearsalMutation,
  useReplyRehearsalMutation,
  useDeleteReplyNoteMutation,
  useDeleteRehearsalMutation,
} = rehearsalsApi
