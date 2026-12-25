/** What the row says about the pictures of a show, and what a press on it opens. */
export interface RowLine {
  is: "stuck" | "waiting" | "tomorrow" | "hint" | "fresh" | "count" | "whole"
  /** How many of them. */
  count: number
  /** null: nothing to press. */
  opens: "stuck" | "fresh" | "album" | null
}

/** The first that is true: what needs somebody stands before what is nice to know. */
export function rowLine({
  stuck,
  waiting,
  hasKeptWaiting,
  isFullDay,
  wantsStage,
  fresh,
  all,
}: {
  /** On this device: refused by the server. */
  stuck: number
  /** On this device: on their way. */
  waiting: number
  /** One of those is to be kept, which is what `wantsStage` asks for. */
  hasKeptWaiting: boolean
  /** The server takes none of this person's before tomorrow. */
  isFullDay: boolean
  /** An admin on the day of the show, before anything of that day is kept. */
  wantsStage: boolean
  /** New ones of others. */
  fresh: number
  /** All that the reader can see, with their own that are only here. */
  all: number
}): RowLine {
  if (stuck > 0) return { is: "stuck", count: stuck, opens: "stuck" }
  const opens = fresh > 0 ? "fresh" : all > 0 ? "album" : null
  if (waiting > 0)
    return { is: isFullDay ? "tomorrow" : "waiting", count: waiting, opens }
  if (wantsStage && !hasKeptWaiting) return { is: "hint", count: 0, opens }
  if (fresh > 0) return { is: "fresh", count: fresh, opens }
  if (all > 0) return { is: "count", count: all, opens }
  return { is: "whole", count: 0, opens }
}
