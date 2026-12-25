import { lazy, Suspense, useState } from "react"
import { Outlet, useLocation, useNavigate } from "react-router-dom"

import { useDeleteSpaceMutation } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { InkScope } from "@/components/shared/ink-scope"
import { TabbedPage } from "@/components/shared/tabbed-page"
import { PageState } from "@/components/states/page-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { notify } from "@/lib/notify"
import { isNotFound } from "@/lib/problem"
import { loadShowForm } from "@/pages/show/load-show-form"
import { ShowHeader } from "@/pages/show/show-header"
import { useTexts } from "@/texts"

const ShowFormDialog = lazy(loadShowForm)

const TABS = ["lineup", "ideas", "rehearsals", "people", "pictures"] as const

/** A show's frame: its cover, the tabs and the open tab. Everything inside takes the show's ink. */
export default function ShowLayout() {
  const t = useTexts("show")
  const { workspaceId, isClubAdmin } = useSession()
  const { space, isLoading, error, refetch, canManage } = useSpaceRoute()
  const navigate = useNavigate()
  const location = useLocation()
  const [editOpen, setEditOpen] = useState(false)
  /** The form loads on first use, then stays so that it can close with its animation. */
  const [editUsed, setEditUsed] = useState(false)
  const openEdit = () => {
    setEditUsed(true)
    setEditOpen(true)
  }
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteShow, deleteState] = useDeleteSpaceMutation()

  if (error && isNotFound(error)) return <PageState kind="gone" />
  if (error && !space) {
    return (
      <PageState
        kind="unavailable"
        action={
          <Button variant="outline" onClick={() => void refetch()}>
            {t.common.retry}
          </Button>
        }
      />
    )
  }

  const confirmDelete = async () => {
    if (!space) return
    try {
      await deleteShow(space.id).unwrap()
      setDeleteOpen(false)
      notify.success(t.show.delete.done({ show: space.name }))
      navigate("/app/shows", { replace: true })
    } catch (failure) {
      notify.failed(failure, t.show.delete.failed({ show: space.name }), {
        retry: () => void confirmDelete(),
      })
    }
  }

  const tabs = TABS.map((to) => ({ to, label: t.common.pages[to] }))
  const openTab = tabs.find(({ to }) => location.pathname.endsWith(`/${to}`))
  const isGear = location.pathname.endsWith("/lineup/gear")
  const title = [isGear ? t.gear.title : openTab?.label, space?.name]
    .filter(Boolean)
    .join(", ")

  return (
    <InkScope ink={space?.cover.ink} className="min-w-0">
      <QueryState
        isLoading={isLoading}
        isError={error !== undefined}
        hasData={space !== undefined}
        what={t.show.what}
        onRetry={() => void refetch()}
        skeleton={<Skeleton className="mx-auto h-72 max-w-6xl md:mt-8" />}
      >
        {space && (
          <>
            <title>{`${title} · Lossify`}</title>
            <TabbedPage
              label={t.show.tabs}
              tabs={tabs}
              header={
                <div className="mx-auto w-full max-w-6xl md:px-8 md:pt-8 md:[@media(height<50rem)]:pt-4">
                  <ShowHeader
                    space={space}
                    canManage={canManage}
                    isClubAdmin={isClubAdmin}
                    onEdit={openEdit}
                    onDelete={() => setDeleteOpen(true)}
                  />
                </div>
              }
            >
              <Outlet />
            </TabbedPage>

            {canManage && workspaceId && editUsed && (
              <Suspense>
                <ShowFormDialog
                  open={editOpen}
                  onOpenChange={setEditOpen}
                  wid={workspaceId}
                  space={space}
                />
              </Suspense>
            )}
            {isClubAdmin && (
              <ConfirmDialog
                open={deleteOpen}
                onOpenChange={setDeleteOpen}
                title={t.show.delete.question({ show: space.name })}
                description={t.show.delete.why}
                confirmLabel={t.show.delete.action}
                cancelLabel={t.show.delete.keep}
                destructive
                pending={deleteState.isLoading}
                typeToConfirm={space.name}
                onConfirm={() => void confirmDelete()}
              />
            )}
          </>
        )}
      </QueryState>
    </InkScope>
  )
}
