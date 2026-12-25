import { useState } from "react"
import { CalendarPlus } from "lucide-react"

import {
  useDisableCalendarLinkMutation,
  useGetCalendarLinkQuery,
  useResetCalendarLinkMutation,
} from "@/app/api/endpoints/workspace"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { CopyButton } from "@/components/shared/copy-button"
import { PendingButton } from "@/components/shared/pending-button"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { notify } from "@/lib/notify"
import { textsNow, useTexts } from "@/texts"

/** A private address that calendar apps read. Off until the caller asks for it. */
export function CalendarLink({ workspaceId }: { workspaceId: string }) {
  const t = useTexts().me.calendar
  const link = useGetCalendarLinkQuery(workspaceId)
  const [create, creating] = useResetCalendarLinkMutation()
  const url = link.data?.url

  const turnOn = async () => {
    try {
      await create(workspaceId).unwrap()
    } catch (error) {
      notify.failed(error, textsNow().me.calendar.connectFailed, {
        retry: () => void turnOn(),
      })
    }
  }

  return (
    <QueryState
      isLoading={link.isLoading}
      isError={link.isError}
      hasData={link.data !== undefined}
      what={t.what}
      onRetry={() => void link.refetch()}
      skeleton={<Skeleton className="h-10 w-48 rounded-full" />}
    >
      {url ? (
        <LinkReady workspaceId={workspaceId} url={url} />
      ) : (
        <PendingButton
          variant="outline"
          className="h-auto min-h-10 max-w-full py-2 whitespace-normal"
          pending={creating.isLoading}
          pendingLabel={t.connecting}
          onClick={() => void turnOn()}
        >
          <CalendarPlus data-icon="inline-start" aria-hidden="true" />
          {t.connect}
        </PendingButton>
      )}
    </QueryState>
  )
}

function LinkReady({ workspaceId, url }: { workspaceId: string; url: string }) {
  const texts = useTexts()
  const t = texts.me.calendar
  const [reset, resetting] = useResetCalendarLinkMutation()
  const [disable, disabling] = useDisableCalendarLinkMutation()
  const [asking, setAsking] = useState<"new" | "off" | null>(null)

  const confirm = async () => {
    try {
      if (asking === "new") {
        await reset(workspaceId).unwrap()
        const { renewed, renewedHint } = textsNow().me.calendar
        notify.success(renewed, renewedHint)
      } else {
        await disable(workspaceId).unwrap()
        notify.success(textsNow().me.calendar.turnedOff)
      }
    } catch (error) {
      notify.failed(error, textsNow().me.calendar.changeFailed)
    }
    setAsking(null)
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
        <div className="grid content-start justify-items-start gap-3">
          <h3 className="font-semibold">{t.apple}</h3>
          <Button
            nativeButton={false}
            render={<a href={url.replace(/^https?:/, "webcal:")} />}
          >
            <CalendarPlus data-icon="inline-start" aria-hidden="true" />
            {t.appleAdd}
          </Button>
          <p className="text-sm text-muted-foreground">{t.appleHow}</p>
        </div>
        <div className="grid content-start justify-items-start gap-3">
          <h3 className="font-semibold">{t.google}</h3>
          <CopyButton text={url} label={texts.common.copyLink} size="default" />
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>{t.googleOpen}</li>
            <li>{t.googlePaste}</li>
          </ol>
        </div>
      </div>
      <p className="max-w-prose text-sm text-pretty text-muted-foreground">
        {t.note}
      </p>
      <div className="-ml-3 flex flex-wrap gap-1">
        <Button variant="ghost" size="sm" onClick={() => setAsking("new")}>
          {t.renew}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setAsking("off")}>
          {t.turnOff}
        </Button>
      </div>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        title={asking === "new" ? t.renewTitle : t.turnOffTitle}
        description={asking === "new" ? t.renewWhy : t.turnOffWhy}
        confirmLabel={asking === "new" ? t.renew : t.turnOff}
        cancelLabel={t.keep}
        pending={resetting.isLoading || disabling.isLoading}
        onConfirm={() => void confirm()}
      />
    </div>
  )
}
