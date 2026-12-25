import { useEffect, useEffectEvent } from "react"

/** By their place on the keyboard: Vietnamese typing changes the letters. Not Space, which presses the focused button. */
export const KEYS = { back: "z", first: "x", second: "c", large: "v" }
type KeyName = keyof typeof KEYS

export interface Action {
  onPress: () => void
  /** Nothing to do at the moment. */
  isOff?: boolean
}

/** The keys of the sorting page. They do what its buttons do, and only when those do. */
export function useSortKeys(actions: Partial<Record<KeyName, Action>>) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    const name = (Object.keys(KEYS) as KeyName[]).find(
      (key) => event.code === `Key${KEYS[key].toUpperCase()}`
    )
    const action = name && actions[name]
    if (action && !action.isOff) action.onPress()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event)
    window.addEventListener("keydown", listener)
    return () => window.removeEventListener("keydown", listener)
  }, [])
}

/** Out of here, as with full screen and the camera. */
export function useEscape(onEscape: () => void) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.defaultPrevented) onEscape()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event)
    window.addEventListener("keydown", listener)
    return () => window.removeEventListener("keydown", listener)
  }, [])
}
