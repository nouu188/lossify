import { Download, Trash2 } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router-dom"

import {
  useGetAiStatusQuery,
  useListAiReportsQuery,
  useUpdateMyAiMutation,
} from "@/app/api/endpoints/ai"
import { useUpdateWorkspaceMutation } from "@/app/api/endpoints/workspace"
import { useSession } from "@/app/session/use-session"
import { Setting } from "@/components/shared/setting"
import { Button } from "@/components/ui/button"
import type { AiStatusDto } from "@/contracts/ai"
import { ConsentForm } from "@/features/ai/consent-form"
import { DeleteHistoryDialog } from "@/features/ai/delete-history-dialog"
import { useFormat } from "@/hooks/use-format"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** The caller's own AI choices: use it or not, be left out, see and delete what is stored. */
export function AiSettings() {
  const { workspaceId } = useSession()
  const { data: status } = useGetAiStatusQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  if (!workspaceId || !status) return null
  return <MySettings workspaceId={workspaceId} status={status} />
}

function MySettings({
  workspaceId,
  status,
}: {
  workspaceId: string
  status: AiStatusDto
}) {
  const t = useTexts("ai")
  const words = t.assistant.mine
  const [update, { isLoading }] = useUpdateMyAiMutation()
  const [asking, setAsking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const available = status.configured && status.enabled
  const on = status.consentedAt !== null

  const save = async (
    body: { consent: false } | { excluded: boolean },
    done: string
  ) => {
    try {
      await update({ wid: workspaceId, body }).unwrap()
      notify.success(done)
    } catch (error) {
      notify.failed(error, t.common.notSaved)
    }
  }
  const toggle = (next: boolean) => {
    if (next) return setAsking(true)
    setAsking(false)
    void save({ consent: false }, words.turnedOff)
  }

  return (
    <section aria-labelledby="ai-settings-title">
      <h2 id="ai-settings-title" className="font-poster text-section">
        Lossify AI
      </h2>
      <p className="mt-1 max-w-prose text-pretty">
        {available
          ? words.does
          : status.configured
            ? words.offInClub
            : words.notYet}{" "}
        <Link
          to="/app/ai/about"
          className="font-medium underline underline-offset-4"
        >
          {words.howItWorks}
        </Link>
      </p>
      <div className="mt-3 divide-y">
        {(available || on) && (
          <Setting
            id="ai-use"
            label={words.use}
            hint={words.useWhy}
            checked={on}
            disabled={isLoading}
            onChange={toggle}
          />
        )}
        {asking && !on && (
          <div className="py-4">
            <div className="rounded-xl bg-muted p-4">
              <ConsentForm onDecline={() => setAsking(false)} />
            </div>
          </div>
        )}
        <Setting
          id="ai-excluded"
          label={words.leaveOut}
          hint={words.leaveOutWhy}
          checked={status.excluded}
          disabled={isLoading}
          onChange={(excluded) =>
            void save({ excluded }, excluded ? words.leftOut : words.included)
          }
        />
      </div>
      {(available || on) && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <a href={`/api/workspaces/${workspaceId}/ai/history`} download />
            }
          >
            <Download data-icon="inline-start" aria-hidden="true" />
            {words.download}
          </Button>
          <Button variant="outline" onClick={() => setDeleting(true)}>
            <Trash2 data-icon="inline-start" aria-hidden="true" />
            {t.assistant.menu.deleteChats}
          </Button>
        </div>
      )}
      {deleting && (
        <DeleteHistoryDialog
          workspaceId={workspaceId}
          onClose={() => setDeleting(false)}
        />
      )}
    </section>
  )
}

/** The club's switch, and the answers people reported. For club admins. */
export function ClubAiSettings() {
  const t = useTexts("ai")
  const words = t.assistant.club
  const { workspaceId } = useSession()
  const { data: status } = useGetAiStatusQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  const [update, { isLoading }] = useUpdateWorkspaceMutation()
  if (!workspaceId || !status) return null

  const save = async (aiEnabled: boolean) => {
    try {
      await update({ wid: workspaceId, body: { aiEnabled } }).unwrap()
      notify.success(aiEnabled ? words.allowed : words.notAllowed)
    } catch (error) {
      notify.failed(error, t.common.notSaved)
    }
  }

  return (
    <section aria-labelledby="club-ai-title">
      <h2 id="club-ai-title" className="font-poster text-section">
        Lossify AI
      </h2>
      <p className="mt-1 max-w-prose text-pretty">
        {!status.configured && `${words.notYet} `}
        <Link
          to="/app/ai/about"
          className="font-medium underline underline-offset-4"
        >
          {words.whatItDoes}
        </Link>
      </p>
      {/* A switch that changes nothing would only raise questions. */}
      {(status.configured || status.enabled) && (
        <div className="mt-3">
          <Setting
            id="club-ai"
            label={words.allow}
            hint={words.allowWhy}
            checked={status.enabled}
            disabled={isLoading}
            onChange={(next) => void save(next)}
          />
        </div>
      )}
      {/* Also while it is off: turning it off may be the answer to a report. */}
      <Reports workspaceId={workspaceId} />
    </section>
  )
}

function Reports({ workspaceId }: { workspaceId: string }) {
  const { assistant: words } = useTexts("ai")
  const format = useFormat()
  const { data: reports = [] } = useListAiReportsQuery(workspaceId)
  if (reports.length === 0) return null
  return (
    <div className="mt-4">
      <h3 className="font-bold">{words.club.reported}</h3>
      <ul className="mt-1 divide-y">
        {reports.map((report) => (
          <li key={report.id} className="py-3">
            <p>
              <span className="font-semibold">
                {words.report.reasons[report.reason]}
              </span>{" "}
              <span className="text-muted-foreground">
                {format.relative(report.createdAt)}
              </span>
            </p>
            <p className="mt-1 text-pretty whitespace-pre-line text-muted-foreground">
              {report.text ?? words.club.textNotShared}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
