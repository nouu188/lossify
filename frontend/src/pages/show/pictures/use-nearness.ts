import { useCallback, useEffect, useRef } from "react"

type Listener = (isNear: boolean) => void
export type Watch = (element: Element, listener: Listener) => () => void

/** One observer for many elements: tells each of them when it comes within one screen of the view, and when it goes. */
export function useNearness(): Watch {
  const observer = useRef<IntersectionObserver | null>(null)
  const listeners = useRef(new Map<Element, Listener>())

  useEffect(
    () => () => {
      observer.current?.disconnect()
      observer.current = null
    },
    []
  )
  return useCallback((element, listener) => {
    observer.current ??= new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries)
          listeners.current.get(target)?.(isIntersecting)
      },
      { rootMargin: "100% 0px" }
    )
    listeners.current.set(element, listener)
    observer.current.observe(element)
    return () => {
      listeners.current.delete(element)
      observer.current?.unobserve(element)
    }
  }, [])
}
