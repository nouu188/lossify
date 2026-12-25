import { Pencil } from "lucide-react"
import { useState } from "react"

import {
  useGetWorkspaceQuery,
  useListMembersQuery,
} from "@/app/api/endpoints/workspace"
import { useSession } from "@/app/session/use-session"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { WorkspaceDto } from "@/contracts/api"
import { ClubAiSettings } from "@/features/ai/ai-settings"
import { useHashTarget } from "@/hooks/use-hash-target"
import { useShortWait } from "@/hooks/use-short-wait"
import { PartsEditor } from "@/pages/club/settings/parts-editor"
import { RenameClubDialog } from "@/pages/club/settings/rename-club-dialog"
import { WhoAddsPictures } from "@/pages/club/settings/who-adds-pictures"
import { WhoInvites } from "@/pages/club/settings/who-invites"
import { describeZone } from "@/lib/time-zones"
import { useTexts } from "@/texts"

/** What is the same for everybody in the club: its name, its clock, its words for parts, who invites people, and Lossify AI. */
export default function SettingsPage() {
  const { settings: t } = useTexts("club")
  const { workspaceId } = useSession()
  const query = useGetWorkspaceQuery(workspaceId ?? "", { skip: !workspaceId })
  // Each part says how many play it: together with the list, never "nobody" first.
  const members = useListMembersQuery(workspaceId ?? "", { skip: !workspaceId })
  const { waits } = useShortWait(members.isLoading)
  const club = waits ? undefined : query.data

  return (
    <QueryState
      isLoading={query.isLoading || waits}
      isError={query.isError}
      hasData={club !== undefined}
      what={t.what}
      onRetry={() => void query.refetch()}
      skeleton={
        <div className="grid gap-10">
          <Skeleton className="h-40" />
          <Skeleton className="h-96" />
        </div>
      }
    >
      {club && <ClubSettings club={club} />}
    </QueryState>
  )
}

/** All of them at once: a link to one of them (`#ai`) lands when they are drawn. */
function ClubSettings({ club }: { club: WorkspaceDto }) {
  useHashTarget(true)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-12 lg:grid-cols-2 lg:grid-rows-[auto_auto_auto_1fr]">
      <NameAndTime club={club} />
      <div className="lg:col-start-2 lg:row-span-4 lg:row-start-1">
        <PartsEditor wid={club.id} saved={club.parts} />
      </div>
      <WhoInvites club={club} />
      <WhoAddsPictures club={club} />
      <div id="ai" tabIndex={-1} className="outline-none">
        <ClubAiSettings />
      </div>
    </div>
  )
}

function NameAndTime({ club }: { club: WorkspaceDto }) {
  const [renaming, setRenaming] = useState(false)
  const texts = useTexts("club")
  const { common, settings: t } = texts
  const zone = describeZone(texts, club.timezone)
  return (
    <section aria-labelledby="name-and-time">
      <h2 id="name-and-time" className="font-poster text-section">
        {t.nameAndTime}
      </h2>
      <div className="mt-3 divide-y">
        <div className="flex flex-wrap items-center gap-4 pb-4">
          <div className="min-w-0 grow basis-40">
            <p className="text-sm text-muted-foreground">{t.name}</p>
            <p className="font-semibold break-words">{club.name}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setRenaming(true)}>
            <Pencil data-icon="inline-start" aria-hidden="true" />
            {common.rename}
          </Button>
        </div>
        <div className="py-4">
          <p className="text-sm text-muted-foreground">{common.timeZone}</p>
          <p className="font-semibold">{zone.city}</p>
          <p className="text-sm text-pretty text-muted-foreground">
            {t.timeZone({ zone: zone.detail })}
          </p>
        </div>
      </div>
      {renaming && (
        <RenameClubDialog
          wid={club.id}
          current={club.name}
          onClose={() => setRenaming(false)}
        />
      )}
    </section>
  )
}
