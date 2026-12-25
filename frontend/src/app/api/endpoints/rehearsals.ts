import type {
  CreateRehearsalInput,
  RehearsalDto,
  RehearsalReply,
  RehearsalWriteResultDto,
  ReplyRehearsalInput,
  SetReplyResultDto,
  UpdateRehearsalInput,
} from "@/contracts/api"
import { api } from "@/app/api/base-api"
import { withWaiting as withAnswers } from "@/app/api/poll-answers"
import type { AppDispatch, RootState } from "@/app/store"

/** One person's answer to one rehearsal. null: they have not answered. */
export type Reply = RehearsalDto["replies"][number] | null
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
 * Answers written down for somebody else that are on their way to the server. Every list that is read meanwhile goes
 * through here, so it never takes a tap back.
 */
const waiting = new Map<string, { reply: Reply }>()
const waitingKey = ({ rehearsalId, memberId }: Omit<ReplyOf, "sid">) =>
  `${rehearsalId} ${memberId}`

const replyIn = (r: RehearsalDto | undefined, memberId: string): Reply =>
  r?.replies.find((x) => x.memberId === memberId) ?? null

function withReply(
  r: RehearsalDto,
  memberId: string,
  reply: Reply
): RehearsalDto {
  const others = r.replies.filter((x) => x.memberId !== memberId)
  return { ...r, replies: reply ? [...others, reply] : others }
}

const withWaiting = (r: RehearsalDto): RehearsalDto =>
  r.calledMemberIds.reduce(
    (shown, memberId) => {
      const line = waiting.get(waitingKey({ rehearsalId: r.id, memberId }))
      return line ? withReply(shown, memberId, line.reply) : shown
    },
    { ...r, again: r.again && withAnswers(r.again) }
  )

/** Shows an answer before the server has it. Afterwards the server's own copy counts, or the one from before. */
const showReplyAtOnce =
  (of: ReplyOf, reply: Reply, saved: Promise<RehearsalDto>) =>
  async (dispatch: AppDispatch, getState: () => RootState): Promise<void> => {
    const { sid, rehearsalId, memberId } = of
    const list = () =>
      rehearsalsApi.endpoints.listRehearsals.select(sid)(getState())
    const show = (next: Reply) =>
      dispatch(
        rehearsalsApi.util.updateQueryData("listRehearsals", sid, (draft) =>
          draft.map((r) =>
            r.id === rehearsalId ? withReply(r, memberId, next) : r
          )
        )
      )
    const key = waitingKey(of)
    const line = { reply }
    const before = replyIn(
      list().data?.find((r) => r.id === rehearsalId),
      memberId
    )
    waiting.set(key, line)
    show(reply)
    const result = await saved.catch(() => null)
    // A later answer for the same person is on its way and says the rest.
    if (waiting.get(key) !== line) return
    waiting.delete(key)
    show(result ? replyIn(result, memberId) : before)
    // Refused, or a list was being read that may be older than this answer.
    if (!result || list().isLoading)
      dispatch(api.util.invalidateTags([{ type: "Rehearsals", id: sid }]))
  }

export const rehearsalsApi = api.injectEndpoints({
  endpoints: (build) => ({
    listRehearsals: build.query<RehearsalDto[], string>({
      query: (sid) => ({ url: `spaces/${sid}/rehearsals` }),
      transformResponse: (rows: RehearsalDto[]) => rows.map(withWaiting),
      providesTags: (_result, _error, sid) => [{ type: "Rehearsals", id: sid }],
      // Whoever comes back after practising a song finds the page as long as it was, and so their place on it.
      keepUnusedDataFor: 600,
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
      { rehearsal: ShownRehearsal; reply: RehearsalReply; note: string }
    >({
      query: ({ rehearsal, reply, note }) => ({
        url: `spaces/${rehearsal.spaceId}/rehearsals/${rehearsal.id}/me`,
        method: "PUT",
        body: { reply, note, ...asShown(rehearsal) },
      }),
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
            shown,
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
            shown,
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
