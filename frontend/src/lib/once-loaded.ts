import { notify } from "@/lib/notify"
import { whenIdle } from "@/lib/when-idle"
import { textsNow } from "@/texts"

/**
 * For what opens over a page and comes with code of its own. Without a connection the page stays as it is and says so:
 * code that a drawing waits for would take the whole page away. Any other failure is for the error page, which can load
 * a new version of the app.
 */
export function onceLoaded(load: () => Promise<unknown>) {
  let isHere = false
  const get = async () => {
    await load()
    isHere = true
  }
  const refuse = () => notify.error(textsNow().common.needsConnection)
  return {
    /** Before anybody asks for it, so that the first press finds it here, also when the connection is gone by then. */
    loadAhead: () =>
      whenIdle(() => {
        if (navigator.onLine) get().catch(() => undefined)
      }),
    open: (show: () => void) => {
      if (isHere) show()
      // Not even tried: a browser may remember that code failed, until the page is loaded again.
      else if (!navigator.onLine) refuse()
      else get().then(show, () => (navigator.onLine ? show() : refuse()))
    },
  }
}
