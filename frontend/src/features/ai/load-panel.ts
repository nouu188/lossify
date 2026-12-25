import { loadTexts } from "@/texts"

/** The assistant's window arrives when someone reaches for its button, and its texts with it. */
export const loadPanel = async () => {
  const [panel] = await Promise.all([
    import("@/features/ai/assistant-panel"),
    loadTexts("ai"),
  ])
  return panel
}
