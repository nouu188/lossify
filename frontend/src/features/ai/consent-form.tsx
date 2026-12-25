import { useState } from "react"
import { Link } from "react-router-dom"

import { useUpdateMyAiMutation } from "@/app/api/endpoints/ai"
import { useSession } from "@/app/session/use-session"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { AI_CONSENT_VERSION } from "@/contracts/constants"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** The choice to use Lossify AI: nothing is ticked beforehand and "Not now" costs nothing. */
export function ConsentForm({
  onDecline,
  onNavigate,
}: {
  onDecline: () => void
  onNavigate?: () => void
}) {
  const { workspaceId, membership } = useSession()
  const [update, { isLoading }] = useUpdateMyAiMutation()
  const [adult, setAdult] = useState(false)
  const { consent: t } = useTexts("ai")
  if (!workspaceId || !membership) return null

  const agree = async () => {
    try {
      await update({
        wid: workspaceId,
        body: { consent: true, consentVersion: AI_CONSENT_VERSION, adult },
      }).unwrap()
    } catch (error) {
      notify.failed(error, t.failed)
    }
  }

  return (
    <section className="grid gap-3 text-pretty">
      <h3 className="text-lg leading-snug font-bold">{t.title}</h3>
      {t.body(membership.workspaceName).map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
        <Checkbox
          checked={adult}
          onCheckedChange={(checked) => setAdult(checked === true)}
          className="size-5"
        />
        {t.adult}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <PendingButton
          pending={isLoading}
          blocked={!adult}
          onClick={() => void agree()}
        >
          {t.agree}
        </PendingButton>
        <Button variant="ghost" onClick={onDecline}>
          {t.decline}
        </Button>
        <Link
          to="/app/ai/about"
          onClick={onNavigate}
          className="ml-auto font-medium underline underline-offset-4"
        >
          {t.more}
        </Link>
      </div>
    </section>
  )
}
