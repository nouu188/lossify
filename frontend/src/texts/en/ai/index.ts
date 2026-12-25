import { about } from "@/texts/en/ai/about"
import { assistant } from "@/texts/en/ai/assistant"
import { consent } from "@/texts/en/ai/consent"

const texts = {
  assistant,
  consent,
  about,
}

export type AiTexts = typeof texts
export default texts
