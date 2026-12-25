import { loadTexts } from "@/texts"

/** It arrives once somebody has set a time, and its texts with it: Home has only the core ones. */
export const loadTimeSetPanel = async () => {
  const [panel] = await Promise.all([
    import("@/pages/show/rehearsals/polls/time-set-panel"),
    loadTexts("show"),
  ])
  return panel
}
