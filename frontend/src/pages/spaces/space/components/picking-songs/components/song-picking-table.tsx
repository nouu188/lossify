import {
  CirclePlus,
  ExternalLink,
  Eye,
  PencilLine,
  Search,
  Trash2,
  Undo2,
} from "lucide-react"
import { useState } from "react"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { RoleIcon } from "@/components/shared/role-badge"
import { ToneShift } from "@/components/shared/tone-shift"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { Section, SongPick } from "@/domain/models"
import type { MusicalRole } from "@/domain/roles"
import {
  assignmentRemoved,
  spaceSongAdded,
  spaceSongRemoved,
  spaceSongUpdated,
} from "@/features/space-planning/planning-slice"
import {
  selectAllAssignments,
  selectAllSongs,
  selectSpaceSongs,
} from "@/features/space-planning/selectors"
import {
  songPickRemoved,
  songPickUpdated,
} from "@/features/song-picking/picking-slice"
import { SongPickDetailDialog } from "@/pages/spaces/space/components/picking-songs/components"

interface SongPickingTableProps {
  spaceId: string
}

const roleColumns: { role: MusicalRole; label: string }[] = [
  { role: "vocal", label: "Vocal" },
  { role: "rap", label: "Rap" },
  { role: "guitar", label: "Guitar thùng" },
  { role: "lead-guitar", label: "Guitar lead 1" },
  { role: "guitar-2", label: "Guitar điện 2" },
  { role: "keyboard", label: "Key" },
  { role: "cajon", label: "Cajon" },
  { role: "bass", label: "Bass" },
]

/** STT, title, the role columns, tone, tone change, source, status, action. */
const TOTAL_COLUMN_COUNT = roleColumns.length + 7

function normalizeSongTitle(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLocaleLowerCase("vi")
}

export function SongPickingTable({ spaceId }: SongPickingTableProps) {
  const dispatch = useAppDispatch()
  const role = useAppSelector((state) => state.session.role)
  const picks = useAppSelector((state) =>
    state.picking.ids
      .map((id) => state.picking.entities[id])
      .filter((pick) => pick?.spaceId === spaceId)
  )
  const songs = useAppSelector(selectAllSongs)
  const assignments = useAppSelector(selectAllAssignments)
  const spaceSongs = useAppSelector((state) => selectSpaceSongs(state, spaceId))
  const sections = useAppSelector((state) =>
    state.planning.sections.ids
      .map((id) => state.planning.sections.entities[id])
      .filter((section) => section?.spaceId === spaceId)
  )
  const songsById = new Map(songs.map((song) => [song.id, song]))
  const isAdmin = role === "admin"
  const [targetSections, setTargetSections] = useState<Record<string, string>>(
    {}
  )
  const [pickToUnfinalize, setPickToUnfinalize] = useState<SongPick | null>(
    null
  )
  const [pickToEdit, setPickToEdit] = useState<SongPick | null>(null)
  const [pickToDelete, setPickToDelete] = useState<SongPick | null>(null)
  const [songQuery, setSongQuery] = useState("")
  const orderedSections = sections.filter((section): section is Section =>
    Boolean(section)
  )
  const normalizedSongQuery = normalizeSongTitle(songQuery.trim())
  const filteredPicks = picks.filter((pick) =>
    normalizeSongTitle(songsById.get(pick.songId)?.title ?? "").includes(
      normalizedSongQuery
    )
  )

  function moveToFinalSongs(pick: SongPick, targetSectionId: string) {
    const targetSection =
      orderedSections.find((section) => section.id === targetSectionId) ??
      orderedSections[0]
    if (!targetSection) {
      return
    }

    const spaceSongId = `space-song-${pick.id}`
    const finalizedSong = {
      id: spaceSongId,
      spaceId,
      songId: pick.songId,
      sectionId: targetSection.id,
      order: 0,
      performanceTone: pick.performanceTone,
      toneChange: pick.toneChange,
      status: "confirmed" as const,
      requiredRoles: pick.requiredRoles ?? [],
      submittedByMemberId: pick.submittedByMemberId,
      createdAt: pick.createdAt,
      updatedAt: pick.updatedAt,
    }
    const reorderedSongs = orderedSections.flatMap((section) => [
      ...spaceSongs
        .filter((spaceSong) => spaceSong.sectionId === section.id)
        .sort((a, b) => a.order - b.order),
      ...(section.id === targetSection.id ? [finalizedSong] : []),
    ])

    const finalizedOrder =
      reorderedSongs.findIndex((spaceSong) => spaceSong.id === spaceSongId) + 1
    dispatch(spaceSongAdded({ ...finalizedSong, order: finalizedOrder }))
    reorderedSongs.forEach((spaceSong, index) => {
      if (spaceSong.id === spaceSongId) {
        return
      }
      dispatch(
        spaceSongUpdated({ id: spaceSong.id, changes: { order: index + 1 } })
      )
    })

    dispatch(songPickUpdated({ id: pick.id, changes: { status: "selected" } }))
    toast.add({
      type: "success",
      title: "Song finalized",
      description: `${songsById.get(pick.songId)?.title ?? "The song"} was added to the lineup.`,
    })
  }

  function unfinalizeSong(pick: SongPick) {
    const spaceSongId = `space-song-${pick.id}`
    const remainingSongs = spaceSongs.filter(
      (spaceSong) => spaceSong.id !== spaceSongId
    )

    const finalizedSong = spaceSongs.find(
      (spaceSong) => spaceSong.id === spaceSongId
    )
    dispatch(spaceSongRemoved(spaceSongId))

    orderedSections
      .flatMap((section) =>
        remainingSongs
          .filter((spaceSong) => spaceSong.sectionId === section.id)
          .sort((a, b) => a.order - b.order)
      )
      .forEach((spaceSong, index) => {
        dispatch(
          spaceSongUpdated({
            id: spaceSong.id,
            changes: { order: index + 1 },
          })
        )
      })
    dispatch(
      songPickUpdated({
        id: pick.id,
        changes: {
          status: "open",
          requiredRoles: finalizedSong?.requiredRoles ?? pick.requiredRoles,
        },
      })
    )
    setPickToUnfinalize(null)
    toast.add({
      type: "success",
      title: "Song returned to picking",
      description: `${songsById.get(pick.songId)?.title ?? "The song"} is open for picking again.`,
    })
  }

  function deletePick(pick: SongPick) {
    const spaceSongId = `space-song-${pick.id}`
    const finalizedSong = spaceSongs.find(
      (spaceSong) => spaceSong.id === spaceSongId
    )

    if (finalizedSong) {
      const remainingSongs = spaceSongs.filter(
        (spaceSong) => spaceSong.id !== spaceSongId
      )
      assignments
        .filter((assignment) => assignment.spaceSongId === spaceSongId)
        .forEach((assignment) => dispatch(assignmentRemoved(assignment.id)))
      dispatch(spaceSongRemoved(spaceSongId))
      orderedSections
        .flatMap((section) =>
          remainingSongs
            .filter((spaceSong) => spaceSong.sectionId === section.id)
            .sort((a, b) => a.order - b.order)
        )
        .forEach((spaceSong, index) => {
          dispatch(
            spaceSongUpdated({
              id: spaceSong.id,
              changes: { order: index + 1 },
            })
          )
        })
    }

    dispatch(songPickRemoved(pick.id))
    setPickToDelete(null)
    toast.add({
      type: "success",
      title: "Song removed from picking",
      description: `${songsById.get(pick.songId)?.title ?? "The song"} was removed from this space.`,
    })
  }

  function renderPickAction(
    pick: SongPick,
    song: { title: string } | undefined,
    mobile = false
  ) {
    const detailAction = (
      <Button
        type="button"
        size={mobile ? "default" : "icon-sm"}
        className={mobile ? "w-full" : undefined}
        variant={mobile ? "outline" : "ghost"}
        aria-label={`${isAdmin ? "Edit" : "View"} ${song?.title ?? "song"}`}
        title={isAdmin ? "Edit candidate" : "View candidate"}
        onClick={() => setPickToEdit(pick)}
      >
        {isAdmin ? <PencilLine /> : <Eye />}
        {mobile && (isAdmin ? "Edit candidate" : "View candidate")}
      </Button>
    )
    const deleteAction = isAdmin ? (
      <Button
        type="button"
        size={mobile ? "default" : "icon-sm"}
        className={
          mobile
            ? "w-full"
            : "text-destructive hover:bg-destructive/10 hover:text-destructive"
        }
        variant="ghost"
        aria-label={`Remove ${song?.title ?? "song"} from picking`}
        title="Remove from picking"
        onClick={() => setPickToDelete(pick)}
      >
        <Trash2 data-icon={mobile ? "inline-start" : undefined} />
        {mobile && "Remove from picking"}
      </Button>
    ) : null

    if (pick.status === "selected") {
      return isAdmin ? (
        <div className={mobile ? "grid gap-2" : "flex justify-end gap-1"}>
          <Button
            type="button"
            size={mobile ? "default" : "sm"}
            className={mobile ? "w-full" : undefined}
            variant="destructive"
            onClick={() => setPickToUnfinalize(pick)}
          >
            <Undo2 data-icon="inline-start" />
            Unfinalize
          </Button>
          {detailAction}
          {deleteAction}
        </div>
      ) : (
        detailAction
      )
    }

    if (isAdmin) {
      return (
        <div
          className={
            mobile ? "grid gap-2" : "flex items-center justify-end gap-2"
          }
        >
          <select
            value={targetSections[pick.id] ?? orderedSections[0]?.id ?? ""}
            className={
              mobile
                ? "h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                : "h-7 max-w-32 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            }
            aria-label={`Destination concept for ${song?.title ?? "song"}`}
            onChange={(event) =>
              setTargetSections((current) => ({
                ...current,
                [pick.id]: event.target.value,
              }))
            }
          >
            {orderedSections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size={mobile ? "default" : "sm"}
            className={mobile ? "w-full" : undefined}
            onClick={() =>
              moveToFinalSongs(
                pick,
                targetSections[pick.id] ?? orderedSections[0]?.id ?? ""
              )
            }
          >
            <CirclePlus data-icon="inline-start" />
            Finalize
          </Button>
          {detailAction}
          {deleteAction}
        </div>
      )
    }

    return detailAction
  }

  return (
    <>
      <div className="relative max-w-sm">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          value={songQuery}
          onChange={(event) => setSongQuery(event.target.value)}
          className="pl-8"
          placeholder="Search by song name"
          aria-label="Search songs by name"
        />
      </div>
      <div className="space-y-3 md:hidden">
        {filteredPicks.map((pick, index) => {
          const song = songsById.get(pick.songId)

          return (
            <Card key={pick.id}>
              <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">#{index + 1}</p>
                  <CardTitle className="mt-1 text-base">
                    {song?.title ?? "Untitled song"}
                  </CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {song?.artist ?? "Artist not set"}
                  </p>
                </div>
                <Badge
                  variant={pick.status === "selected" ? "success" : "info"}
                >
                  {pick.status === "selected" ? "Finalized" : "Open"}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <span>Tone: {pick.performanceTone || "—"}</span>
                  <span className="flex items-center gap-1">
                    Lên tone:{" "}
                    <ToneShift
                      from={pick.performanceTone}
                      to={pick.toneChange}
                    />
                  </span>
                  <span>
                    {song?.youtubeUrl ? "Source linked" : "Source missing"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Role coverage is set once the song is finalized.
                </p>
                {renderPickAction(pick, song, true)}
              </CardContent>
            </Card>
          )
        })}
        {!filteredPicks.length && (
          <div className="rounded-lg border border-dashed px-4 py-10 text-center">
            <Search className="mx-auto size-5 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No songs found</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try a different song name.
            </p>
          </div>
        )}
      </div>
      <div className="hidden w-full max-w-full min-w-0 overflow-hidden rounded-lg border bg-card md:block">
        <Table className="min-w-[1900px]">
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead className="w-14">STT</TableHead>
              <TableHead className="sticky left-0 z-30 min-w-60 bg-muted">
                Tên bài hát
              </TableHead>
              {roleColumns.map((column) => (
                <TableHead key={column.role} className="min-w-36">
                  <span className="flex items-center gap-1.5">
                    <RoleIcon role={column.role} className="size-3.5" />
                    {column.label}
                  </span>
                </TableHead>
              ))}
              <TableHead className="min-w-20">Tone</TableHead>
              <TableHead className="min-w-28">Lên tone</TableHead>
              <TableHead className="min-w-32">Source</TableHead>
              <TableHead className="min-w-28">Status</TableHead>
              <TableHead className="sticky right-0 z-30 min-w-72 bg-muted text-right">
                Action
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredPicks.map((pick, index) => {
              const song = songsById.get(pick.songId)

              return (
                <TableRow key={pick.id}>
                  <TableCell className="text-muted-foreground">
                    {index + 1}
                  </TableCell>
                  <TableCell className="sticky left-0 z-10 bg-card whitespace-normal">
                    <p className="font-medium">
                      {song?.title ?? "Untitled song"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {song?.artist ?? "Artist not set"}
                    </p>
                  </TableCell>
                  {roleColumns.map((column) => (
                    <TableCell
                      key={column.role}
                      className="max-w-40 whitespace-normal"
                    >
                      <span
                        className="text-muted-foreground"
                        title="Roles are set after finalizing"
                      >
                        —
                      </span>
                    </TableCell>
                  ))}
                  <TableCell>{pick.performanceTone || "—"}</TableCell>
                  <TableCell>
                    <ToneShift
                      from={pick.performanceTone}
                      to={pick.toneChange}
                    />
                  </TableCell>
                  <TableCell>
                    {song?.youtubeUrl ? (
                      <Button
                        variant="link"
                        size="xs"
                        className="h-auto px-0"
                        render={
                          <a
                            href={song.youtubeUrl}
                            target="_blank"
                            rel="noreferrer"
                          />
                        }
                      >
                        Open source
                        <ExternalLink data-icon="inline-end" />
                      </Button>
                    ) : (
                      <span className="text-muted-foreground">Missing</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={pick.status === "selected" ? "success" : "info"}
                    >
                      {pick.status === "selected" ? "Finalized" : "Open"}
                    </Badge>
                  </TableCell>
                  <TableCell className="sticky right-0 z-10 bg-card text-right">
                    {renderPickAction(pick, song)}
                  </TableCell>
                </TableRow>
              )
            })}
            {!filteredPicks.length && (
              <TableRow>
                <TableCell
                  colSpan={TOTAL_COLUMN_COUNT}
                  className="h-32 text-center text-muted-foreground"
                >
                  No songs match your search.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {pickToEdit && (
        <SongPickDetailDialog
          pick={pickToEdit}
          open
          onOpenChange={(open) => !open && setPickToEdit(null)}
        />
      )}
      <AlertDialog
        open={Boolean(pickToUnfinalize)}
        onOpenChange={(open) => !open && setPickToUnfinalize(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unfinalize this song?</AlertDialogTitle>
            <AlertDialogDescription>
              {pickToUnfinalize
                ? `${songsById.get(pickToUnfinalize.songId)?.title ?? "This song"} will return to the picking pool and be removed from the finalized lineup.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel render={<Button variant="outline" />}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              render={<Button variant="destructive" />}
              onClick={() =>
                pickToUnfinalize && unfinalizeSong(pickToUnfinalize)
              }
            >
              Unfinalize song
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={Boolean(pickToDelete)}
        onOpenChange={(open) => !open && setPickToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this song from picking?</AlertDialogTitle>
            <AlertDialogDescription>
              {pickToDelete
                ? `${songsById.get(pickToDelete.songId)?.title ?? "This song"} will be removed from this space’s picking pool. If it is finalized, its lineup entry and assignments will also be removed. The song stays in the catalog.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel render={<Button variant="outline" />}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              render={<Button variant="destructive" />}
              onClick={() => pickToDelete && deletePick(pickToDelete)}
            >
              Remove song
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
