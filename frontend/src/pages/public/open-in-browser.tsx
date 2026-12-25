import { useState } from "react"

import { Button } from "@/components/ui/button"
import { copyText } from "@/lib/clipboard"
import { wayOut, type InAppBrowser } from "@/lib/in-app-browser"
import { notify } from "@/lib/notify"
import { textsNow, useTexts } from "@/texts"
import type { SignInFor } from "@/texts/values"

/**
 * The way out of an app whose own browser Google refuses. Nobody can tell whether the first button does something in
 * this version of the app, so copying the link always stands beside it.
 */
export function OpenInBrowser({
  inApp,
  address,
  to,
}: {
  inApp: InAppBrowser
  /** Without anything that the app added to it. */
  address: string
  to: SignInFor
}) {
  const t = useTexts()
  const { inApp: words } = t.signIn
  const [showsAddress, setShowsAddress] = useState(false)
  const href = wayOut(address, inApp)

  const copy = async () => {
    if (await copyText(address)) notify.success(textsNow().signIn.inApp.copied)
    else setShowsAddress(true)
  }

  return (
    <div className="grid gap-3">
      <p className="text-pretty">{words.why({ app: inApp.app, to })}</p>
      {href && (
        <Button
          size="lg"
          nativeButton={false}
          render={<a href={href} />}
          onClick={(event) => {
            // Facebook on an iPhone follows no link with such an address, but opens a window with it.
            if (inApp.os !== "ios" || inApp.app !== "Facebook") return
            event.preventDefault()
            window.open(href)
          }}
        >
          {words.open}
        </Button>
      )}
      <Button
        size="lg"
        variant={href ? "outline" : "default"}
        onClick={() => void copy()}
      >
        {t.common.copyLink}
      </Button>
      {showsAddress && (
        <div role="alert" className="grid gap-1">
          <p>{t.shared.cannotCopy}</p>
          <p className="wrap-anywhere select-all">{address}</p>
        </div>
      )}
      <p className="text-sm text-pretty text-muted-foreground">
        {words.byHand({ canOpen: href !== null })}
      </p>
    </div>
  )
}
