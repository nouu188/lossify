import { Outlet, ScrollRestoration } from "react-router-dom"

import type { ViewState } from "@/hooks/use-view-params"
import { PageAnnouncer } from "@/layouts/page-announcer"

/**
 * Around every page of somebody who is signed in, also those without the shell: stage view, sorting, the camera. The
 * shell goes when one of them opens. What has to outlive it is here: the place on each page and the place of the keyboard.
 */
export function SignedIn() {
  return (
    <>
      <Outlet />
      <PageAnnouncer />
      {/* Every page opened from outside has the key "default": without its path it would start where the last one was left. */}
      <ScrollRestoration
        getKey={({ key, pathname, state }) =>
          (state as ViewState | null)?.over?.scrollKey ??
          (key === "default" ? pathname : key)
        }
      />
    </>
  )
}
