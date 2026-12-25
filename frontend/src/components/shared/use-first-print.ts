import { useEffect, useState } from "react"

import type { Cover } from "@/contracts/api"

/** Drawings that have been printed since the app was opened. */
const printed = new Set<string>()

/**
 * The class that prints a drawing into register (index.css). Only the first time: on the way back, or on the next page
 * of the same show, the cover is there already, and to print it again would make it vanish first.
 */
export function useFirstPrint({ motif, ink }: Cover): string | undefined {
  const key = `${motif} ${ink}`
  const [isNew] = useState(() => !printed.has(key))
  useEffect(() => void printed.add(key), [key])
  return isNew ? "plate" : undefined
}
