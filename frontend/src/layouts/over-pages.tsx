import { Outlet } from "react-router-dom"

import { useKeepLoaded } from "@/app/api/use-keep-loaded"

/** Around the camera and the sorting page: people open them from another page for a moment, often with a poor signal. */
export function OverPages() {
  useKeepLoaded()
  return <Outlet />
}
