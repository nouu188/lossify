import { useCallback, useState } from "react"

/** The server takes four requests of a person at a time, and a folder can keep it waiting for seconds. */
const AT_ONCE = 2

/**
 * Which folders may be looked up: those that were answered already, and two more. `isNew`: added a moment ago. They come
 * first, wherever the page is scrolled to, and then what is near the view.
 */
export function useTurns(isNew: readonly string[]) {
  const [near, setNear] = useState<string[]>([])
  const [answered, setAnswered] = useState<string[]>([])
  const onNear = useCallback(
    (albumId: string, isNear: boolean) =>
      setNear((now) => [
        ...now.filter((id) => id !== albumId),
        ...(isNear ? [albumId] : []),
      ]),
    []
  )
  const onAnswered = useCallback(
    (albumId: string) =>
      setAnswered((now) => (now.includes(albumId) ? now : [...now, albumId])),
    []
  )
  const mayAsk = [
    ...answered,
    ...[...new Set([...isNew, ...near])]
      .filter((id) => !answered.includes(id))
      .slice(0, AT_ONCE),
  ]
  return { mayAsk, onNear, onAnswered }
}
