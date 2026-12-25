import { useEffect, useRef, useState } from "react"

import {
  useGetSortListQuery,
  useLazyGetSortNamesQuery,
} from "@/app/api/endpoints/picture-sort"
import { CloseOnBack } from "@/components/shared/close-on-back"
import { CopyButton } from "@/components/shared/copy-button"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import type { SortedPictureDto } from "@/contracts/api"
import { SORT, type SortList } from "@/contracts/constants"
import { withoutEnding } from "@/features/pictures/picture-file"
import { askedOriginals, downloadOriginals, forgetAsked } from "@/lib/originals"
import { useTexts } from "@/texts"

/**
 * The files as the camera made them, twenty at a time, for whoever edits them on a computer. The app cannot know which
 * of them arrived, so it remembers what was asked for and helps to check.
 */
export default function OriginalsSheet({
  spaceId,
  only,
  hasRaw,
  hasNames,
  open,
  onOpenChange,
}: {
  spaceId: string
  only: SortList
  hasRaw: boolean
  /** This server can ask Google what the files are called. */
  hasNames: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTexts("pictures")
  const words = t.sort.originals
  const { data } = useGetSortListQuery({ sid: spaceId, only })
  const pictures = data?.pictures ?? []
  const [asked, setAsked] = useState(() => new Set(askedOriginals(spaceId)))
  /** Those of the last press. */
  const [last, setLast] = useState<SortedPictureDto[]>([])
  const [isRunning, setRunning] = useState(false)
  const [getNames, names] = useLazyGetSortNamesQuery()

  const missing = pictures.filter(({ driveId }) => !asked.has(driveId))
  const next = missing.slice(0, SORT.originals)
  const isFirst = missing.length === pictures.length
  const label = isFirst
    ? words.first(next.length)
    : missing.length === next.length
      ? words.last(next.length)
      : words.next(next.length)

  const main = useRef<HTMLButtonElement>(null)
  const copy = useRef<HTMLButtonElement>(null)
  const take = async (refs: SortedPictureDto[]) => {
    setRunning(true)
    const done = downloadOriginals(spaceId, refs)
    setAsked(new Set(askedOriginals(spaceId)))
    await done
    setRunning(false)
  }
  const nameList = names.data?.names ?? null
  // It stands where the button was that asked for them.
  const hasNameList = nameList !== null && nameList.length > 0
  useEffect(() => {
    if (hasNameList && document.activeElement === document.body)
      copy.current?.focus()
  }, [hasNameList])
  const nameOf = new Map(nameList?.map(({ driveId, name }) => [driveId, name]))
  const lastWithName = last.filter(({ driveId }) => nameOf.has(driveId))

  const askForNames = (label: string) => (
    <PendingButton
      variant="outline"
      size="sm"
      pending={names.isFetching}
      pendingLabel={t.common.loading}
      onClick={() => void getNames({ sid: spaceId, only })}
    >
      {label}
    </PendingButton>
  )

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={words.title}
      initialFocus={() => main.current}
      footer={
        <div className="dialog-buttons w-full">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t.common.close}
          </Button>
          {(next.length > 0 || isRunning) && (
            <PendingButton
              ref={main}
              pending={isRunning}
              pendingLabel={words.running}
              onClick={() => {
                setLast(next)
                void take(next)
              }}
            >
              {label}
            </PendingButton>
          )}
        </div>
      }
    >
      {open && <CloseOnBack onBack={() => onOpenChange(false)} />}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 text-sm">
        <div className="grid gap-1.5 text-pretty">
          <p role="status" className="font-semibold">
            {words.count({ all: pictures.length, open: missing.length })}
          </p>
          <p className="text-muted-foreground">{words.how}</p>
          {hasRaw && <p className="text-muted-foreground">{words.raw}</p>}
          {!isFirst && !isRunning && (
            <Button
              variant="ghost"
              size="sm"
              className="-ml-3 justify-self-start"
              onClick={() => {
                forgetAsked(spaceId)
                const first = pictures.slice(0, SORT.originals)
                setLast(first)
                void take(first)
                // This one is gone while they download.
                main.current?.focus()
              }}
            >
              {words.startAgain}
            </Button>
          )}
        </div>
        {last.length > 0 && !isRunning && (
          <div className="grid justify-items-start gap-2 border-t pt-4">
            <p>
              {words.check(last.length)}
              {lastWithName.length > 0 && ` ${words.pressName}`}
            </p>
            {lastWithName.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {lastWithName.map((picture) => (
                  <li key={picture.driveId}>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => void downloadOriginals(spaceId, [picture])}
                    >
                      {nameOf.get(picture.driveId)}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2 empty:hidden">
              {hasNames && !nameList && askForNames(words.showNames)}
              {lastWithName.length < last.length && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void take(last)}
                >
                  {words.again(last.length)}
                </Button>
              )}
            </div>
          </div>
        )}
        {hasNames && (
          <div className="grid justify-items-start gap-2 border-t pt-4">
            <p className="text-pretty text-muted-foreground">
              {words.lightroom}
            </p>
            {hasNameList ? (
              <CopyButton
                ref={copy}
                label={words.copyNames(nameList.length)}
                text={nameList
                  .map(({ name }) => withoutEnding(name))
                  .join(", ")}
              />
            ) : (
              askForNames(words.getNames(pictures.length))
            )}
          </div>
        )}
        {!names.isFetching &&
          (names.isError || (names.data && !nameList?.length)) && (
            <p role="status">{words.noNames}</p>
          )}
      </div>
    </ResponsiveDialog>
  )
}
