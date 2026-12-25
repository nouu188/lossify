import { Suspense } from "react"
import { RouterProvider } from "react-router-dom"

import { RouteFallback } from "@/app/route-fallback"
import { router } from "@/app/router"

export function App() {
  return (
    // For a page that uses texts it did not name in the router: it waits for them here instead of failing.
    <Suspense fallback={<RouteFallback />}>
      <RouterProvider router={router} />
    </Suspense>
  )
}

export default App
