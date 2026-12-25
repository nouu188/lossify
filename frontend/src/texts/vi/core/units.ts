import type { CoreTexts } from "@/texts/en/core"
import { count, minutes, number, shortNumber } from "@/texts/vi/words"

export const units: CoreTexts["units"] = {
  number: (n) => number(n),
  shortNumber: (n) => shortNumber(n),
  songs: (n) => count(n, "bài"),
  rehearsals: (n) => count(n, "buổi tập"),
  people: (n) => count(n, "người"),
  minutes: (n) => minutes(n),
}
