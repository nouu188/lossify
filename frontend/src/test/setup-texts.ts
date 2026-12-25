import { afterEach } from "vitest"

import ai from "@/texts/en/ai"
import club from "@/texts/en/club"
import core from "@/texts/en/core"
import pictures from "@/texts/en/pictures"
import show from "@/texts/en/show"
import { putTexts } from "@/texts"

/** The language of all tests that do not say another one. They check English sentences. */
export const en = { core, show, pictures, club, ai }

putTexts("en", en)
afterEach(() => putTexts("en", en))
