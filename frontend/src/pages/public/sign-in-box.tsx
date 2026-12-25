import { useEffect, useState } from "react"

import {
  useGetAuthConfigQuery,
  useGoogleLoginMutation,
} from "@/app/api/endpoints/auth"
import { CopyButton } from "@/components/shared/copy-button"
import { StartingNote } from "@/components/states/starting-note"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { inAppHere, maybeInApp } from "@/lib/in-app-browser"
import { isBecause, notTheirConnection, problemMessage } from "@/lib/problem"
import { DevSignIn } from "@/pages/public/dev-sign-in"
import { GoogleButton } from "@/pages/public/google-button"
import { OpenInBrowser } from "@/pages/public/open-in-browser"
import { useTexts } from "@/texts"
import type { SignInFor } from "@/texts/values"

/** How long after coming back to the page Google's answer may still be on its way. */
const ANSWER_MS = 2000

/** Signing in on the page that needs it. The page itself sees in `getMe` that it worked. */
export function SignInBox({
  address,
  to,
  isIn = false,
}: {
  /** Of this page, to open or paste it somewhere else. */
  address: string
  to: SignInFor
  /** It worked, and the page it leads to is on its way: until then nothing here changes. */
  isIn?: boolean
}) {
  const inApp = inAppHere()
  return inApp ? (
    <OpenInBrowser inApp={inApp} address={address} to={to} />
  ) : (
    <WaysToSignIn address={address} isIn={isIn} />
  )
}

function WaysToSignIn({ address, isIn }: { address: string; isIn: boolean }) {
  const { signIn: t, common } = useTexts()
  const config = useGetAuthConfigQuery()
  // Signing in empties the cache, and the ways to do it would be gone before the page is.
  const [ways, setWays] = useState(config.data)
  if (config.data && config.data !== ways) setWays(config.data)
  const slowConfig = useDelayedPending(config.isLoading && !ways)
  const [googleLogin, googleState] = useGoogleLoginMutation()
  // What went wrong, not a sentence: somebody may change the language now. `error`: undefined when they gave up.
  const [failure, setFailure] = useState<{ error?: unknown } | null>(null)
  const { stuck, asked, answered } = useNoAnswer()

  const onGoogleCredential = async (credential: string | undefined) => {
    answered()
    if (!credential) {
      setFailure({})
      return
    }
    setFailure(null)
    try {
      await googleLogin({ credential }).unwrap()
    } catch (error) {
      setFailure({ error })
    }
  }

  const clientId = ways?.googleClientId ?? null
  const devLoginOn = ways?.devLogin === true

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {failure && (
        <p role="alert" className="text-destructive-text">
          {!failure.error
            ? t.cancelled
            : isBecause(failure.error, "database-full")
              ? t.full
              : problemMessage(failure.error, t.failed)}
        </p>
      )}

      {slowConfig && <Skeleton className="h-11 w-70 rounded-full" />}
      {/* Also while somebody who has pressed Google's button waits. */}
      <StartingNote />
      {!slowConfig && clientId && (
        <div className="grid gap-3">
          <GoogleButton
            clientId={clientId}
            onPress={asked}
            onCredential={(credential) => void onGoogleCredential(credential)}
          />
          <p role="status" className="text-muted-foreground empty:hidden">
            {(googleState.isLoading || isIn) && t.signingIn}
          </p>
          {stuck && (
            <div role="status" className="grid justify-items-start gap-2">
              <p className="text-sm text-pretty">{t.stuck}</p>
              <CopyButton
                text={address}
                label={common.copyLink}
                className="pointer-coarse:min-h-11"
              />
            </div>
          )}
        </div>
      )}
      {!slowConfig && devLoginOn && (
        <DevSignIn
          isIn={isIn}
          onTry={() => setFailure(null)}
          onFailed={(error) => setFailure({ error })}
        />
      )}
      {!clientId && !devLoginOn && ways && <p>{t.notSetUp}</p>}

      {config.isError && (
        <div className="grid justify-items-start gap-3">
          <p>{notTheirConnection(config.error) ?? t.unreachable}</p>
          <Button variant="outline" onClick={() => void config.refetch()}>
            {common.retry}
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * Google does not say when its window was closed or never opened. So: its button was pressed, the page is in front, and
 * no answer comes.
 */
function useNoAnswer() {
  const [stuck, setStuck] = useState(() =>
    maybeInApp(
      navigator.userAgent,
      window.matchMedia("(display-mode: standalone)").matches
    )
  )
  const [waiting, setWaiting] = useState(false)

  useEffect(() => {
    if (!waiting) return
    let timer = 0
    const look = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (document.hasFocus()) setStuck(true)
      }, ANSWER_MS)
    }
    look()
    window.addEventListener("focus", look)
    return () => {
      window.removeEventListener("focus", look)
      window.clearTimeout(timer)
    }
  }, [waiting])

  return {
    stuck,
    asked: () => setWaiting(true),
    answered: () => {
      setWaiting(false)
      setStuck(false)
    },
  }
}
