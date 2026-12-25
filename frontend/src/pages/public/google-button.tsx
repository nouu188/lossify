import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { useLanguage, useTexts } from "@/texts"

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(config: {
            client_id: string
            callback: (response: { credential?: string }) => void
          }): void
          renderButton(
            element: HTMLElement,
            options: Record<string, unknown>
          ): void
        }
      }
    }
  }
}

const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client"

let loading: Promise<void> | undefined

function loadGoogle(): Promise<void> {
  if (window.google?.accounts.id) return Promise.resolve()
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script")
    script.src = GOOGLE_SCRIPT
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      // Another try needs a new tag.
      loading = undefined
      script.remove()
      reject(new Error("Google sign-in didn't load"))
    }
    document.head.append(script)
  })
  return loading
}

/** Google's own sign-in button, loaded from Google when it is shown. Google writes on it, in the language it is told. */
export function GoogleButton({
  clientId,
  onPress,
  onCredential,
}: {
  clientId: string
  /** Google's window opens now, or should. Nobody says when it is closed without an answer. */
  onPress?: () => void
  /** `undefined` when the person closed Google's window without choosing an account. */
  onCredential: (credential: string | undefined) => void
}) {
  const t = useTexts()
  const language = useLanguage()
  const holder = useRef<HTMLDivElement>(null)
  const latest = useRef({ onPress, onCredential })
  const [attempt, setAttempt] = useState(1)
  const [failedAttempt, setFailedAttempt] = useState(0)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    latest.current = { onPress, onCredential }
  })

  useEffect(() => {
    let left = false
    const start = () => {
      const id = window.google?.accounts.id
      if (left || !id) return
      id.initialize({
        client_id: clientId,
        callback: (response) =>
          latest.current.onCredential(response.credential),
      })
      setReady(true)
    }
    loadGoogle().then(start, () => {
      if (!left) setFailedAttempt(attempt)
    })
    return () => {
      left = true
    }
  }, [clientId, attempt])

  useEffect(() => {
    if (!ready || !holder.current) return
    holder.current.replaceChildren()
    window.google?.accounts.id.renderButton(holder.current, {
      theme: "outline",
      size: "large",
      // eslint-disable-next-line texts/no-untranslated -- the name Google gives this kind of button
      text: "continue_with",
      shape: "pill",
      width: 280,
      locale: language,
      click_listener: () => latest.current.onPress?.(),
    })
  }, [ready, language])

  if (failedAttempt === attempt)
    return (
      <div role="alert" className="grid justify-items-start gap-3">
        <p>{t.signIn.googleBlocked}</p>
        <Button variant="outline" onClick={() => setAttempt(attempt + 1)}>
          {t.common.retry}
        </Button>
      </div>
    )
  // Google's frame has no dark version: without a light scheme the browser paints a white box around it.
  return <div ref={holder} className="min-h-11 scheme-light" />
}
