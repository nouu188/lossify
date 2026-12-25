import { lazy, Suspense, useMemo, useState } from "react"
import { Plus } from "lucide-react"
import { useSearchParams } from "react-router-dom"

import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { Page, PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/states/empty-state"
import { QueryState } from "@/components/states/query-state"
import { RegionError } from "@/components/states/region-error"
import { Button } from "@/components/ui/button"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { loadShowForm } from "@/pages/show/load-show-form"
import { PastShows } from "@/pages/shows/past-shows"
import { sortShows } from "@/pages/shows/sort-shows"
import { ShelfSkeleton, UpcomingShelf } from "@/pages/shows/upcoming-shelf"
import { useTexts } from "@/texts"

const ShowFormDialog = lazy(loadShowForm)

/** The club's shows as covers on a shelf. No poster here: the covers are the page. */
export default function ShowsPage() {
  const { common, shows: t } = useTexts()
  const { workspaceId, isClubAdmin } = useSession()
  const format = useFormat()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const [form, setForm] = useState(() => {
    const open = params.get("new") === "1" && isClubAdmin
    return { open, used: open }
  })
  const query = useListSpacesQuery(workspaceId ?? "", { skip: !workspaceId })
  const shows = useMemo(
    () => sortShows(query.data ?? [], now, format.timeZone),
    [query.data, now, format.timeZone]
  )
  const hasShows = (query.data?.length ?? 0) > 0

  const changeFormOpen = (open: boolean) => {
    setForm({ open, used: true })
    if (!open && params.has("new")) setParams({}, { replace: true })
  }

  const newShowButton = isClubAdmin && (
    <Button
      onClick={() => changeFormOpen(true)}
      onPointerEnter={() => void loadShowForm()}
      onFocus={() => void loadShowForm()}
    >
      <Plus data-icon="inline-start" aria-hidden="true" />
      {common.newShow}
    </Button>
  )

  return (
    <Page className="space-y-8">
      <PageHeader
        title={common.pages.shows}
        actions={hasShows && newShowButton}
      />

      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        hasData={query.data !== undefined}
        what={t.what}
        onRetry={() => void query.refetch()}
        skeleton={<ShelfSkeleton />}
      >
        {hasShows ? (
          <div className="space-y-14">
            {shows.upcoming.length > 0 ? (
              <UpcomingShelf shows={shows.upcoming} now={now} />
            ) : (
              <p className="text-muted-foreground">
                {isClubAdmin ? t.nothingAhead.club : t.nothingAhead.yours}
              </p>
            )}
            {shows.past.length > 0 && (
              <PastShows
                shows={shows.past}
                now={now}
                withCovers={shows.upcoming.length === 0}
              />
            )}
          </div>
        ) : (
          <EmptyState
            kind={isClubAdmin ? "first-run" : "waiting"}
            title={isClubAdmin ? t.first.title : t.waiting.title}
            description={isClubAdmin ? t.first.text : t.waiting.text}
            action={newShowButton}
          />
        )}
      </QueryState>

      {query.isError && query.data !== undefined && (
        <RegionError what={t.what} onRetry={() => void query.refetch()} />
      )}

      {form.used && workspaceId && (
        <Suspense>
          <ShowFormDialog
            open={form.open}
            onOpenChange={changeFormOpen}
            wid={workspaceId}
          />
        </Suspense>
      )}
    </Page>
  )
}
