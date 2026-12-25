import { act } from "@testing-library/react"

import ai from "@/texts/vi/ai"
import club from "@/texts/vi/club"
import core from "@/texts/vi/core"
import pictures from "@/texts/vi/pictures"
import show from "@/texts/vi/show"
import { putTexts } from "@/texts"

export const vi = { core, show, pictures, club, ai }

/** The rest of this test is in Vietnamese. setup-texts.ts goes back to English after it. */
export const inVietnamese = () => act(() => putTexts("vi", vi))
