import { inWords } from "@/contracts/problems"
import type { Outcome } from "@/pages/show/pictures/camera/taking"
import type { Texts } from "@/texts"

/** What became of the last picture: the line of the page and the toast say the same. */
export function outcomeWords(t: Texts, now: Outcome): string {
  const words = t.backstage
  switch (now.is) {
    case "sent":
    case "waits":
      return words[now.is](now.count)
    case "refused":
      return words.refused({
        why: now.because ? inWords(t.problems, now.because) : null,
      })
    case "full":
      return words.full(now)
    default:
      return words[now.is]
  }
}
