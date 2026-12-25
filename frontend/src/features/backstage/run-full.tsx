import { lazy, Suspense } from "react"

import type { FullOf } from "@/features/backstage/backstage-full"
import { loadFull } from "@/features/backstage/load-full"

const BackstageFull = lazy(loadFull)

/** The whole screen, whose code comes with the first press. */
export const RunFull = (props: FullOf) => (
  <Suspense>
    <BackstageFull {...props} />
  </Suspense>
)
