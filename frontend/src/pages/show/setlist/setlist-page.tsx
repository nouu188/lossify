import { useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { Copy, Printer, Radio, SlidersHorizontal } from "lucide-react"

import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { BackLink } from "@/components/shared/back-link"
import { Page } from "@/components/shared/page-header"
import { EmptyState } from "@/components/states/empty-state"
import { PageState } from "@/components/states/page-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useFormat } from "@/hooks/use-format"
import { buildSetlistText } from "@/lib/chat-messages"
import { copyText } from "@/lib/clipboard"
import { notify } from "@/lib/notify"
import { isNotFound } from "@/lib/problem"
import { orderNames, runningOrder } from "@/pages/show/setlist/running-order"
import {
  SetlistOptions,
  type SetlistOptionValues,
} from "@/pages/show/setlist/setlist-options"
import { SetlistSheet } from "@/pages/show/setlist/setlist-sheet"
import { useStoredOptions } from "@/hooks/use-stored-options"
import { useTexts } from "@/texts"

const DEFAULTS: SetlistOptionValues = {
  textSize: "medium",
  people: true,
  keys: true,
  tempo: true,
  notes: true,
}

/** The running order to print, to send to the sound engineer, or to read on the way to the venue. */
export default function SetlistPage() {
  const { spaceId, space, error, refetch } = useSpaceRoute()
  const t = useTexts("show")
  const format = useFormat()
  const songs = useListSongsQuery(spaceId, { skip: spaceId === "" })
  const members = useListSpaceMembersQuery(spaceId, { skip: spaceId === "" })
  const [options, setOptions] = useStoredOptions("Lossify.setlist.v1", DEFAULTS)
  const [uncopied, setUncopied] = useState<string | null>(null)
  const copyButton = useRef<HTMLButtonElement>(null)

  const order = useMemo(
    () =>
      space && songs.data && members.data
        ? runningOrder(space.lineup, songs.data, members.data)
        : undefined,
    [space, songs.data, members.data]
  )
  const empty = order?.length === 0

  if (error && isNotFound(error)) return <PageState kind="gone" />

  const copy = async () => {
    if (!space || !order) return
    const text = buildSetlistText(t, {
      showName: space.name,
      day: format.dayOf(space.eventAt),
      time: format.time(space.eventAt),
      venue: space.venue,
      sections: order.map((section) => ({
        name: section.name,
        songs: section.songs.map((song) => ({
          title: song.title,
          artist: song.artist,
          tone: options.keys ? song.tone : null,
          toneChange: options.keys ? song.toneChange : null,
          tempo: options.tempo ? song.tempo : null,
          meter: options.tempo ? song.meter : null,
          parts: options.people
            ? song.parts.map((part) => ({
                name: part.name,
                people: orderNames(t, part.people),
              }))
            : [],
        })),
      })),
    })
    if (await copyText(text)) notify.success(t.setlist.copied)
    else setUncopied(text)
  }

  return (
    <Page className="print:max-w-none print:p-0">
      <title>
        {`${space ? t.setlist.tab({ show: space.name }) : t.common.pages.setlist} · Lossify`}
      </title>
      <BackLink to={`/app/shows/${spaceId}/lineup`} className="print:hidden">
        {/* Not "Setlist": that is what this page is called as well. */}
        {space?.name ?? t.common.pages.lineup}
      </BackLink>

      <div
        data-ink={space?.cover.ink}
        className="mt-3 grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1fr)_15rem] print:mt-0 print:block"
      >
        {!empty && (
          <aside
            aria-label={t.setlist.options.label}
            className="grid gap-6 lg:sticky lg:top-8 lg:col-start-2 lg:row-start-1 print:hidden"
          >
            {/* In pairs, each button as wide as its words need. */}
            <div className="flex flex-wrap gap-2 *:min-w-[34%] *:grow lg:grid">
              <Button disabled={!order} onClick={() => window.print()}>
                <Printer data-icon="inline-start" aria-hidden="true" />
                {t.setlist.print}
              </Button>
              <Button
                ref={copyButton}
                variant="outline"
                disabled={!order}
                onClick={() => void copy()}
              >
                <Copy data-icon="inline-start" aria-hidden="true" />
                {t.setlist.copyAsText}
              </Button>
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link to={`/app/shows/${spaceId}/stage`} />}
              >
                <Radio data-icon="inline-start" aria-hidden="true" />
                {t.common.pages.stage}
              </Button>
              <Popover>
                <PopoverTrigger
                  render={
                    <Button
                      variant="outline"
                      className="lg:hidden pointer-coarse:min-h-11"
                    />
                  }
                >
                  <SlidersHorizontal
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  {t.setlist.options.open}
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  aria-label={t.setlist.options.label}
                  className="p-4 text-base"
                >
                  <SetlistOptions value={options} onChange={setOptions} />
                </PopoverContent>
              </Popover>
            </div>
            <div className="max-lg:hidden">
              <SetlistOptions value={options} onChange={setOptions} />
            </div>
          </aside>
        )}

        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <QueryState
            isLoading={!order}
            isError={Boolean(error) || songs.isError || members.isError}
            hasData={order !== undefined}
            what={t.setlist.what}
            onRetry={() => {
              void refetch()
              void songs.refetch()
              void members.refetch()
            }}
            skeleton={
              <div className="grid gap-8" aria-busy="true">
                <Skeleton className="h-40 rounded-cover lg:h-56" />
                <Skeleton className="h-96" />
              </div>
            }
          >
            {space && order && (
              <SetlistSheet space={space} order={order} options={options} />
            )}
            {empty && (
              <EmptyState
                kind="waiting"
                title={t.setlist.empty.title}
                description={t.setlist.empty.why}
              />
            )}
          </QueryState>
        </div>
      </div>

      <Dialog
        open={uncopied !== null}
        onOpenChange={(open) => !open && setUncopied(null)}
      >
        <DialogContent finalFocus={copyButton}>
          <DialogHeader>
            <DialogTitle>{t.setlist.byHand.title}</DialogTitle>
            <DialogDescription>{t.setlist.byHand.why}</DialogDescription>
          </DialogHeader>
          <Textarea
            readOnly
            aria-label={t.setlist.byHand.text}
            value={uncopied ?? ""}
            className="h-72 max-h-[50dvh] text-sm"
            onFocus={(event) => event.currentTarget.select()}
          />
        </DialogContent>
      </Dialog>
    </Page>
  )
}
