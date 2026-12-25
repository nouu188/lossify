import { useCallback, useState } from "react"

/** Options remembered on this device. Storage may be blocked: the options then last until the page closes. */
export function useStoredOptions<T extends object>(key: string, defaults: T) {
  const [options, setOptions] = useState<T>(() => {
    try {
      return {
        ...defaults,
        ...(JSON.parse(window.localStorage.getItem(key) ?? "{}") as Partial<T>),
      }
    } catch {
      return defaults
    }
  })

  const change = useCallback(
    (next: Partial<T>) => {
      const changed = { ...options, ...next }
      setOptions(changed)
      try {
        window.localStorage.setItem(key, JSON.stringify(changed))
      } catch {
        // Kept for this visit only.
      }
    },
    [key, options]
  )

  return [options, change] as const
}
