import { api } from "@/app/api/base-api"
import type { AppDispatch, RootState } from "@/app/store"
import type {
  AddGearInput,
  ChangeGearInput,
  GearAnswerInput,
  GearDto,
  GearPeopleInput,
  GearTimeInput,
  GearWriteResultDto,
  UndoInput,
} from "@/contracts/api"

/** Every change of a list, by its route. Each answers with the whole list. */
export type GearWrite =
  | { method: "POST"; path: ""; body: AddGearInput }
  | { method: "PATCH"; path: ""; body: GearTimeInput }
  | { method: "PATCH"; path: "/thing"; body: ChangeGearInput }
  | { method: "PUT"; path: "/people"; body: GearPeopleInput }
  | { method: "PUT"; path: "/me"; body: GearAnswerInput }
  | { method: "PUT"; path: `/answers/${string}`; body: GearAnswerInput }
  | { method: "POST"; path: "/undo"; body: UndoInput }

export const gearApi = api.injectEndpoints({
  endpoints: (build) => ({
    getGear: build.query<GearDto, string>({
      query: (sid) => ({ url: `spaces/${sid}/gear` }),
      transformResponse: (gear: GearDto, _meta, sid) => {
        const line = lines.get(sid)
        if (!line) return gear
        line.saved = gear
        return shownIn(line, gear)
      },
      providesTags: (_result, _error, sid) => [{ type: "Gear", id: sid }],
    }),
    /** Only through `saveGear`, which keeps the changes in order. */
    writeGear: build.mutation<GearWriteResultDto, { sid: string } & GearWrite>({
      query: ({ sid, method, path, body }) => ({
        url: `spaces/${sid}/gear${path}`,
        method,
        body,
      }),
      invalidatesTags: ["Home"],
    }),
  }),
})

export const { useGetGearQuery } = gearApi

/** Puts a change on a list. It also goes on top of lists that have it already, so doing it twice must be the same. */
export type GearChange = (gear: GearDto) => GearDto

/** A show whose list is being changed. */
interface Line {
  /** The newest list that the server has sent. Missing: this page has not read it. */
  saved: GearDto | undefined
  /** What the server has not confirmed yet, oldest first. */
  waiting: GearChange[]
  /** Ends when the newest change has its answer. */
  done: Promise<unknown>
}

/** By show. Kept here and not in a component: leaving the page does not stop the saving. */
const lines = new Map<string, Line>()

const shownIn = ({ waiting }: Line, gear: GearDto) =>
  waiting.reduce((shown, change) => change(shown), gear)

/**
 * Shows a change at once and saves it after those before it, so that each one is about what the screen showed. A slower
 * answer never takes a tap back. When it is refused, only this change goes and the list is read again.
 */
export const saveGear =
  (sid: string, write: GearWrite, change: GearChange) =>
  async (
    dispatch: AppDispatch,
    getState: () => RootState
  ): Promise<GearWriteResultDto> => {
    const list = () => gearApi.endpoints.getGear.select(sid)(getState())
    const line = lines.get(sid) ?? {
      saved: list().data,
      waiting: [],
      done: Promise.resolve(),
    }
    lines.set(sid, line)
    const show = () => {
      const { saved } = line
      if (saved)
        dispatch(
          gearApi.util.updateQueryData("getGear", sid, () =>
            shownIn(line, saved)
          )
        )
    }
    line.waiting.push(change)
    show()
    const answer = line.done.then(() =>
      dispatch(
        gearApi.endpoints.writeGear.initiate(
          { sid, ...write },
          { track: false }
        )
      ).unwrap()
    )
    line.done = answer.catch(() => {})
    let isSaved = false
    try {
      const result = await answer
      line.saved = result.gear
      isSaved = true
      return result
    } finally {
      line.waiting = line.waiting.filter((other) => other !== change)
      show()
      if (line.waiting.length === 0) lines.delete(sid)
      // Refused, or a list is being read that may be older than this answer.
      if (!isSaved || list().isLoading)
        dispatch(api.util.invalidateTags([{ type: "Gear", id: sid }]))
    }
  }
