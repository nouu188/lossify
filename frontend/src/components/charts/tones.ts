/** What a mark stands for. The colours are the chart tokens in index.css; the words always stand next to them. */
export type Tone = "yes" | "best" | "some" | "count" | "late" | "no" | "none"

/** `best`, `yes`, `some` are three steps of one ink. `none` is an empty outline: somebody or some answer is missing. */
export const TONE_CLASS: Record<Tone, string> = {
  best: "bg-chart-step-5 text-on-chart-step-5",
  yes: "bg-chart-step-4 text-on-chart-step-4",
  some: "bg-chart-step-3 text-on-chart-step-3",
  count: "bg-chart-count",
  late: "bg-chart-late",
  no: "bg-chart-no",
  // Drawn inside the box, so an outline is never larger than what it stands for.
  none: "inset-ring-[1.5px] inset-ring-chart-none text-on-chart-step-3",
}

/** More people, stronger ink, with a number on it. Which one: `stepOf`. The first is nobody. */
export const STEP_CLASS = [
  "",
  "bg-chart-step-1 text-on-chart-step-3",
  "bg-chart-step-2 text-on-chart-step-3",
  "bg-chart-step-3 text-on-chart-step-3",
  "bg-chart-step-4 text-on-chart-step-4",
  "bg-chart-step-5 text-on-chart-step-5",
]
