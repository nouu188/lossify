import { onceLoaded } from "@/lib/once-loaded"
import { loadTexts } from "@/texts"

export const loadFull = async () => {
  const [full] = await Promise.all([
    import("@/features/backstage/backstage-full"),
    loadTexts("pictures"),
  ])
  return full
}
/** A row on which something is new asks for it ahead. */
export const fullCode = onceLoaded(loadFull)
