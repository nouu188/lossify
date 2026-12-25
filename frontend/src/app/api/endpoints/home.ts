import type { HomeDto } from "@/contracts/api"
import { api } from "@/app/api/base-api"

const homeApi = api.injectEndpoints({
  endpoints: (build) => ({
    getHome: build.query<HomeDto, string>({
      query: (wid) => ({ url: `workspaces/${wid}/home` }),
      providesTags: ["Home"],
    }),
  }),
})

export const { useGetHomeQuery } = homeApi
