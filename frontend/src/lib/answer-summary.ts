import type { OverviewRehearsalDto } from "@/contracts/api"
import type { Texts } from "@/texts"

/** "6 coming, 1 late, 2 no answer". The same words wherever answers are counted: `t.shared.answers.counts`. */
export const rehearsalAnswers = (t: Texts, r: OverviewRehearsalDto): string =>
  t.shared.answers.counts({
    yes: r.yes,
    late: r.late,
    no: r.no,
    none: r.waitingFor.length,
  })
