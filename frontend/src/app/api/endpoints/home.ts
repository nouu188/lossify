import type { HomeDto } from "@/contracts/api"
import { api } from "@/app/api/base-api"
import { withWaiting } from "@/app/api/poll-answers"

export const homeApi = api.injectEndpoints({
  endpoints: (build) => ({
    getHome: build.query<HomeDto, string>({
      query: (wid) => ({ url: `workspaces/${wid}/home` }),
      transformResponse: (home: HomeDto) => ({
        ...home,
        shows: home.shows.map((show) => ({
          ...show,
          polls: show.polls.map(withWaiting),
          nextRehearsals: show.nextRehearsals.map((r) => ({
            ...r,
            again: r.again && withWaiting(r.again),
          })),
        })),
      }),
      providesTags: ["Home"],
    }),
  }),
})

export const { useGetHomeQuery } = homeApi
