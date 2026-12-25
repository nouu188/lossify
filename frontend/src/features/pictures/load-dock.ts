import { loadTexts } from "@/texts"

/** The dock arrives with the first picture somebody opens, and its texts with it. */
export const loadDock = async () => {
  const [dock] = await Promise.all([
    import("@/features/pictures/picture-dock"),
    loadTexts("pictures"),
  ])
  return dock
}
