import {
  createElement,
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react"

import { whenIdle } from "@/lib/when-idle"

/** public/sw.js has the code when there is no connection. */
const canLoad = () =>
  navigator.onLine || Boolean(navigator.serviceWorker?.controller)

/**
 * A part that no first picture of a page needs, like sheets and messages. Its code comes once the page stands
 * (`main.tsx`), or at once when somebody is faster. Then it is here for good: nothing waits for it a second time.
 */
export function latePart<Props extends object>(
  load: () => Promise<ComponentType<Props>>
) {
  let here: ComponentType<Props> | undefined
  const waiting = new Set<() => void>()
  const subscribe = (tell: () => void) => {
    waiting.add(tell)
    return () => void waiting.delete(tell)
  }

  const get = async () => {
    if (here) return
    // Not even tried: a browser may remember that code failed, until the page is loaded again.
    if (!canLoad()) throw new Error("No connection")
    here = await load()
    waiting.forEach((tell) => tell())
  }
  /** Before anybody asks for it, so that the first press finds it here. */
  const loadAhead = () => whenIdle(() => void get().catch(() => undefined))
  const useIsHere = () => useSyncExternalStore(subscribe, () => Boolean(here))

  /**
   * Loads it now, for whoever cannot go on without it. `onOffline`: there is no connection, so there is no part. Any
   * other failure is for the error page, which can load a new version of the app. Answers whether it is here.
   */
  function useWanted(isWanted = true, onOffline?: () => void) {
    const isHere = useIsHere()
    const isMissing = !isHere && isWanted
    const [failure, setFailure] = useState<unknown>()
    if (failure) throw failure
    const failed = useEffectEvent((error: unknown) =>
      navigator.onLine ? setFailure(error) : onOffline?.()
    )
    useEffect(() => {
      if (isMissing) get().catch(failed)
    }, [isMissing])
    return isHere
  }

  /** `meanwhile`: what stands there as long as the code is on its way. */
  function Part({
    meanwhile = null,
    ...props
  }: Props & { meanwhile?: ReactNode }) {
    return useIsHere() && here
      ? createElement(here, props as unknown as Props)
      : meanwhile
  }
  return { Part, get, loadAhead, useWanted }
}
