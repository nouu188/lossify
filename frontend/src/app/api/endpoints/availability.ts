import type {
  AgreeFreeTimeInput,
  ChangeFreeTimeInput,
  FreeTimeDto,
  PutBackFreeTimeResultDto,
  RangeQuery,
  SpaceAvailabilityDto,
  UndoInput,
} from "@/contracts/api"
import { api } from "@/app/api/base-api"

/** Whose free time: the reader's own, or that of somebody they may fill it in for. */
interface Person {
  wid: string
  memberId: string
}

const rangeParams = (range: RangeQuery) => ({ from: range.from, to: range.to })
const freeTimeOf = ({ wid, memberId }: Person) =>
  `workspaces/${wid}/members/${memberId}/availability`

export const availabilityApi = api.injectEndpoints({
  endpoints: (build) => ({
    listSlots: build.query<FreeTimeDto, Person & RangeQuery>({
      query: (args) => ({ url: freeTimeOf(args), params: rangeParams(args) }),
      // An event about somebody else's free time names only SpaceAvailability.
      providesTags: (_result, _error, { memberId }) => [
        "MyAvailability",
        { type: "SpaceAvailability", id: memberId },
      ],
    }),
    /** All of it is saved, or nothing. */
    changeFreeTime: build.mutation<
      void,
      Person & { body: ChangeFreeTimeInput }
    >({
      query: ({ body, ...person }) => ({
        url: `${freeTimeOf(person)}/changes`,
        method: "POST",
        body,
        // It arrives also when the tab is closed. One change is far below the 64 KB that browsers take for that.
        keepalive: true,
      }),
      invalidatesTags: ["MyAvailability", "Home", "SpaceAvailability"],
    }),
    /** Everything that others changed goes. The answer has the way back. */
    putBackFreeTime: build.mutation<PutBackFreeTimeResultDto, Person>({
      query: (person) => ({
        url: `${freeTimeOf(person)}/put-back`,
        method: "POST",
      }),
      invalidatesTags: ["MyAvailability", "Home", "SpaceAvailability"],
    }),
    restoreFreeTime: build.mutation<void, Person & UndoInput>({
      query: ({ undoId, ...person }) => ({
        url: `${freeTimeOf(person)}/restore`,
        method: "POST",
        body: { undoId },
      }),
      invalidatesTags: ["MyAvailability", "Home", "SpaceAvailability"],
    }),
    /** "That's right", to what others changed in the reader's own free time. */
    agreeFreeTime: build.mutation<
      void,
      { wid: string; body: AgreeFreeTimeInput }
    >({
      query: ({ wid, body }) => ({
        url: `workspaces/${wid}/availability/agree`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["MyAvailability", "Home", "SpaceAvailability"],
    }),
    getSpaceAvailability: build.query<
      SpaceAvailabilityDto,
      { sid: string } & RangeQuery
    >({
      query: ({ sid, ...range }) => ({
        url: `spaces/${sid}/availability`,
        params: rangeParams(range),
      }),
      providesTags: (_result, _error, { sid }) => [
        { type: "SpaceAvailability", id: sid },
      ],
      // As long as the rehearsals: its warnings would otherwise push the page down after coming back from a song.
      keepUnusedDataFor: 600,
    }),
  }),
})

export const {
  useListSlotsQuery,
  useChangeFreeTimeMutation,
  usePutBackFreeTimeMutation,
  useRestoreFreeTimeMutation,
  useAgreeFreeTimeMutation,
  useGetSpaceAvailabilityQuery,
} = availabilityApi
