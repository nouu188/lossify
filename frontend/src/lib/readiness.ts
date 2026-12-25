import type { Readiness } from "@/contracts/api"

const RANK: Record<Readiness, number> = { learning: 1, nearly: 2, ready: 3 }

/** Sorts what needs the most practice first; 0 = nothing said yet. */
export const readinessRank = (value: Readiness | null) =>
  value ? RANK[value] : 0
