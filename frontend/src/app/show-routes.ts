import {
  redirect,
  replace,
  type LoaderFunctionArgs,
  type ShouldRevalidateFunctionArgs,
} from "react-router-dom"

import { spacesApi } from "@/app/api/endpoints/spaces"
import { store } from "@/app/store"

/** Then a placeholder is due (use-delayed-pending.ts). */
const LIMIT_MS = 400

/** The browser has the address already: it was opened by itself, or somebody goes back. */
const isThere = ({ url }: Request) =>
  window.location.pathname === new URL(url).pathname

/**
 * The address of a show opens its setlist. Before anything of the show is drawn: as an element of the page this would
 * show the poster first, without a tab. The way back never stops here. A link leads on to the setlist as if it named
 * it, and where the browser has the address already, it takes its place.
 */
export function toSetlist({ params, request }: LoaderFunctionArgs) {
  const setlist = `/app/shows/${params.spaceId}/lineup`
  return isThere(request) ? replace(setlist) : redirect(setlist)
}

/**
 * A link to a show that was not open yet: the page with the link stays until the poster is known. Otherwise there would
 * be nothing at all between the two. True when that took too long: the page has waited then and opens with its
 * placeholder.
 */
export async function knowShow({ params, request }: LoaderFunctionArgs) {
  const { spaceId } = params
  // The address that only leads on to the setlist does not wait: the setlist does.
  const leadsOn = request.url.endsWith(`/${spaceId}`)
  if (!spaceId || leadsOn || isThere(request)) return false
  const { initiate } = spacesApi.endpoints.getSpace
  return Promise.race([
    store.dispatch(initiate(spaceId, { subscribe: false })).then(() => false),
    new Promise<boolean>((resolve) => setTimeout(resolve, LIMIT_MS, true)),
  ])
}

/** Not with every tab and filter of the same show. */
export const isOtherShow = ({
  currentParams,
  nextParams,
}: ShouldRevalidateFunctionArgs) => currentParams.spaceId !== nextParams.spaceId
