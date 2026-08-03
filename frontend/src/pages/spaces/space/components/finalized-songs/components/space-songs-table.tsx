import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Eye,
  GripVertical,
  PencilLine,
  Trash2,
} from "lucide-react"
import type * as React from "react"
import { useState } from "react"
import { useNavigate } from "react-router-dom"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { RoleIcon, RoleIconRow } from "@/components/shared/role-badge"
import { ToneShift } from "@/components/shared/tone-shift"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import type { Assignment, Member, Section, SpaceSong } from "@/domain/models"
import type { MusicalRole } from "@/domain/roles"
import { SONG_STATUS_LABELS, SONG_STATUS_VARIANTS } from "@/domain/statuses"
import {
  selectAllAssignments,
  selectAllMembers,
  selectAllSongs,
  selectSpaceSongs,
} from "@/features/space-planning/selectors"
import {
  assignmentRemoved,
  sectionUpdated,
  spaceSongRemoved,
  spaceSongUpdated,
} from "@/features/space-planning/planning-slice"
import {
  type DropEdge,
  reorderLineup,
  shiftTarget,
} from "@/features/space-planning/reorder"

const roleColumns: { role: MusicalRole; label: string; className?: string }[] =
  [
    { role: "vocal", label: "Vocal" },
    { role: "rap", label: "Rap" },
    { role: "guitar", label: "Guitar thùng" },
    { role: "lead-guitar", label: "Guitar lead 1" },
    { role: "guitar-2", label: "Guitar điện 2" },
    { role: "keyboard", label: "Key" },
    { role: "cajon", label: "Cajon" },
    { role: "bass", label: "Bass" },
  ]

/**
 * STT, title, the role columns, tone, tone change, source, status, action.
 * Derived rather than written by hand: a concept row that spans more columns
 * than the header defines makes the browser invent the extra columns, which
 * showed up as dead space past the sticky action column.
 */
const TOTAL_COLUMN_COUNT = roleColumns.length + 7

type DropTarget = { id: string; edge: DropEdge }

/** "after" once the pointer passes the vertical midpoint of the row. */
function dropEdgeFor(event: React.DragEvent<HTMLElement>): DropEdge {
  const rect = event.currentTarget.getBoundingClientRect()
  return event.clientY - rect.top > rect.height / 2 ? "after" : "before"
}

/**
 * Replaces the browser's default drag image.
 *
 * The default is a snapshot of the dragged element, and these rows contain
 * `position: sticky` cells. Those cells snapshot at their pinned offsets rather
 * than their layout positions, so the ghost came out at the table's full scroll
 * width with dead space between the pinned columns and the rest of the row.
 * A compact chip avoids that and also names what is being moved.
 */
function useRowDragImage() {
  return (event: React.DragEvent, label: string) => {
    const chip = document.createElement("div")
    chip.className = "row-drag-chip"
    chip.textContent = label
    document.body.append(chip)
    event.dataTransfer.setDragImage(chip, 12, 12)
    // The browser copies the node during this tick, so it can go straight after.
    window.setTimeout(() => chip.remove(), 0)
  }
}

interface SpaceSongsTableProps {
  spaceId: string
}

export function SpaceSongsTable({ spaceId }: SpaceSongsTableProps) {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const [hasHorizontalScroll, setHasHorizontalScroll] = useState(false)
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)
  const [songToDelete, setSongToDelete] = useState<SpaceSong | null>(null)
  const spaceSongs = useAppSelector((state) => selectSpaceSongs(state, spaceId))
  const songs = useAppSelector(selectAllSongs)
  const members = useAppSelector(selectAllMembers)
  const assignments = useAppSelector(selectAllAssignments)
  const isAdmin = useAppSelector((state) => state.session.role === "admin")
  const sections = useAppSelector((state) =>
    state.planning.sections.ids
      .map((id) => state.planning.sections.entities[id])
      .filter((section) => section?.spaceId === spaceId)
  )
  const orderedSections = sections.filter((section): section is Section =>
    Boolean(section)
  )

  const songsById = new Map(songs.map((song) => [song.id, song]))
  const membersById = new Map(members.map((member) => [member.id, member]))
  const assignmentsBySpaceSongId = new Map<string, Assignment[]>()

  for (const assignment of assignments) {
    const current = assignmentsBySpaceSongId.get(assignment.spaceSongId) ?? []
    current.push(assignment)
    assignmentsBySpaceSongId.set(assignment.spaceSongId, current)
  }

  function moveSong(
    draggedSongId: string,
    targetSectionId: string,
    targetSongId?: string,
    edge: DropEdge = "before"
  ) {
    if (!isAdmin) {
      return
    }

    const updates = reorderLineup({
      songs: spaceSongs,
      sectionIds: orderedSections.map((section) => section.id),
      draggedSongId,
      targetSectionId,
      targetSongId,
      edge,
    })

    if (updates.length === 0) {
      return
    }

    updates.forEach((update) => {
      dispatch(
        spaceSongUpdated({
          id: update.id,
          changes: { order: update.order, sectionId: update.sectionId },
        })
      )
    })

    const draggedSong = spaceSongs.find((song) => song.id === draggedSongId)
    const targetSection = orderedSections.find(
      (section) => section.id === targetSectionId
    )
    const songTitle = draggedSong
      ? (songsById.get(draggedSong.songId)?.title ?? "Song")
      : "Song"
    toast.add({
      type: "success",
      title: "Song reordered",
      description: `${songTitle} moved to ${targetSection?.name ?? "the lineup"}.`,
    })
  }

  function shiftSong(songId: string, direction: -1 | 1) {
    const target = shiftTarget({
      songs: spaceSongs,
      sectionIds: orderedSections.map((section) => section.id),
      songId,
      direction,
    })

    if (!target) {
      return
    }

    moveSong(songId, target.targetSectionId, target.targetSongId, target.edge)
  }

  function deleteSong(spaceSong: SpaceSong) {
    const remainingSongs = spaceSongs.filter((song) => song.id !== spaceSong.id)
    assignments
      .filter((assignment) => assignment.spaceSongId === spaceSong.id)
      .forEach((assignment) => dispatch(assignmentRemoved(assignment.id)))
    dispatch(spaceSongRemoved(spaceSong.id))
    orderedSections
      .flatMap((section) =>
        remainingSongs
          .filter((song) => song.sectionId === section.id)
          .sort((a, b) => a.order - b.order)
      )
      .forEach((song, index) => {
        dispatch(
          spaceSongUpdated({ id: song.id, changes: { order: index + 1 } })
        )
      })
    setSongToDelete(null)
    toast.add({
      type: "success",
      title: "Finalized song removed",
      description: `${songsById.get(spaceSong.songId)?.title ?? "The song"} was removed from the lineup.`,
    })
  }

  return (
    <>
      <div className="space-y-5 md:hidden">
        {orderedSections.map((section) => {
          const sectionSongs = spaceSongs.filter(
            (song) => song.sectionId === section.id
          )

          return (
            <section key={section.id} className="space-y-3">
              <h3 className="text-sm font-semibold">{section.name}</h3>
              {sectionSongs.map((spaceSong) => (
                <MobileFinalSongCard
                  key={spaceSong.id}
                  spaceSong={spaceSong}
                  song={songsById.get(spaceSong.songId)}
                  sectionOptions={orderedSections}
                  isAdmin={isAdmin}
                  canMoveUp={spaceSong.order > 1}
                  canMoveDown={spaceSong.order < spaceSongs.length}
                  onMoveToConcept={(sectionId) =>
                    moveSong(spaceSong.id, sectionId)
                  }
                  onShift={(direction) => shiftSong(spaceSong.id, direction)}
                  onOpen={() => void navigate(spaceSong.id)}
                  onDelete={() => setSongToDelete(spaceSong)}
                />
              ))}
            </section>
          )
        })}
      </div>
      <div className="hidden w-full max-w-full min-w-0 overflow-hidden rounded-lg border bg-card md:block">
        <Table
          className="min-w-[1900px]"
          onContainerScroll={(event) =>
            setHasHorizontalScroll(event.currentTarget.scrollLeft > 0)
          }
        >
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
              <TableHead className="sticky right-0 z-30 w-24 bg-muted text-right">
                Action
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orderedSections.map((section) => {
              const sectionSongs = spaceSongs.filter(
                (spaceSong) => spaceSong.sectionId === section.id
              )

              return (
                <SectionRows
                  key={section.id}
                  section={section}
                  spaceSongs={sectionSongs}
                  songsById={songsById}
                  membersById={membersById}
                  assignmentsBySpaceSongId={assignmentsBySpaceSongId}
                  isAdmin={isAdmin}
                  hasHorizontalScroll={hasHorizontalScroll}
                  dropTarget={dropTarget}
                  onDropTargetChange={setDropTarget}
                  onMoveSong={moveSong}
                  onOpen={(spaceSongId) => void navigate(spaceSongId)}
                  onDelete={setSongToDelete}
                />
              )
            })}
          </TableBody>
        </Table>
      </div>
      <AlertDialog
        open={Boolean(songToDelete)}
        onOpenChange={(open) => !open && setSongToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this finalized song?</AlertDialogTitle>
            <AlertDialogDescription>
              {songToDelete
                ? `${songsById.get(songToDelete.songId)?.title ?? "This song"} and its member assignments will be removed from the finalized lineup. The song stays in the catalog.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel render={<Button variant="outline" />}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              render={<Button variant="destructive" />}
              onClick={() => songToDelete && deleteSong(songToDelete)}
            >
              Remove song
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function MobileFinalSongCard({
  spaceSong,
  song,
  sectionOptions,
  isAdmin,
  canMoveUp,
  canMoveDown,
  onMoveToConcept,
  onShift,
  onOpen,
  onDelete,
}: {
  spaceSong: SpaceSong
  song?: { title: string; artist: string; youtubeUrl?: string }
  sectionOptions: Section[]
  isAdmin: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  onMoveToConcept: (sectionId: string) => void
  onShift: (direction: -1 | 1) => void
  onOpen: () => void
  onDelete: () => void
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">#{spaceSong.order}</p>
          <CardTitle className="mt-1 text-base">
            {song?.title ?? "Untitled song"}
          </CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {song?.artist ?? "Artist not set"}
          </p>
        </div>
        <Badge variant={SONG_STATUS_VARIANTS[spaceSong.status]}>
          {SONG_STATUS_LABELS[spaceSong.status]}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          <span>Tone: {spaceSong.performanceTone || "—"}</span>
          <span className="flex items-center gap-1">
            Lên tone:{" "}
            <ToneShift
              from={spaceSong.performanceTone}
              to={spaceSong.toneChange}
            />
          </span>
          <span>{song?.youtubeUrl ? "Source linked" : "Source missing"}</span>
        </div>
        {/* Mobile has no role columns, so instrumentation would otherwise be
            invisible until the detail dialog is opened. */}
        {spaceSong.requiredRoles.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Roles</span>
            <RoleIconRow
              roles={spaceSong.requiredRoles.map(
                (requirement) => requirement.role
              )}
            />
          </div>
        )}
        {isAdmin && (
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <select
              value={spaceSong.sectionId}
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              aria-label={`Move ${song?.title ?? "song"} to concept`}
              onChange={(event) => onMoveToConcept(event.target.value)}
            >
              {sectionOptions.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              disabled={!canMoveUp}
              onClick={() => onShift(-1)}
            >
              <ArrowUp data-icon="inline-start" />
              Earlier
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!canMoveDown}
              onClick={() => onShift(1)}
            >
              <ArrowDown data-icon="inline-start" />
              Later
            </Button>
          </div>
        )}
        <Button
          type="button"
          className="w-full"
          variant="outline"
          onClick={onOpen}
        >
          {isAdmin ? "Manage final song" : "View final song"}
        </Button>
        {isAdmin && (
          <Button
            type="button"
            className="w-full"
            variant="destructive"
            onClick={onDelete}
          >
            <Trash2 data-icon="inline-start" />
            Remove song
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

interface SectionRowsProps {
  section: Section
  spaceSongs: SpaceSong[]
  songsById: Map<string, { title: string; artist: string; youtubeUrl?: string }>
  membersById: Map<string, Member>
  assignmentsBySpaceSongId: Map<string, Assignment[]>
  isAdmin: boolean
  hasHorizontalScroll: boolean
  dropTarget: DropTarget | null
  onDropTargetChange: (target: DropTarget | null) => void
  onMoveSong: (
    draggedSongId: string,
    targetSectionId: string,
    targetSongId?: string,
    edge?: DropEdge
  ) => void
  onOpen: (spaceSongId: string) => void
  onDelete: (spaceSong: SpaceSong) => void
}

function SectionRows({
  section,
  spaceSongs,
  songsById,
  membersById,
  assignmentsBySpaceSongId,
  isAdmin,
  hasHorizontalScroll,
  dropTarget,
  onDropTargetChange,
  onMoveSong,
  onOpen,
  onDelete,
}: SectionRowsProps) {
  const dispatch = useAppDispatch()
  const setRowDragImage = useRowDragImage()
  const [isEditingConcept, setIsEditingConcept] = useState(false)
  const [conceptName, setConceptName] = useState(section.name)

  function saveConcept() {
    const name = conceptName.trim() || section.name
    dispatch(
      sectionUpdated({
        id: section.id,
        changes: { name },
      })
    )
    setIsEditingConcept(false)
    toast.add({
      type: "success",
      title: "Concept updated",
      description: `${name} was renamed.`,
    })
  }

  return (
    <>
      <TableRow
        className={cn(
          "hover:bg-transparent",
          // Dropping on a concept header puts the song at the top of that
          // concept, so the rule sits under the header.
          dropTarget?.id === section.id &&
            "shadow-[inset_0_-2px_0_0_var(--primary)]"
        )}
        onDragOver={(event) => {
          if (!isAdmin) {
            return
          }
          event.preventDefault()
          onDropTargetChange({ id: section.id, edge: "after" })
        }}
        onDragLeave={() => {
          if (dropTarget?.id === section.id) {
            onDropTargetChange(null)
          }
        }}
        onDrop={(event) => {
          if (!isAdmin) {
            return
          }
          event.preventDefault()
          onDropTargetChange(null)
          onMoveSong(event.dataTransfer.getData("text/plain"), section.id)
        }}
      >
        <TableCell
          colSpan={TOTAL_COLUMN_COUNT}
          className="bg-muted py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          {isEditingConcept ? (
            <div
              className={`sticky left-0 z-20 flex w-fit items-center gap-2 bg-muted ${hasHorizontalScroll ? "px-3" : "px-1"}`}
            >
              <Input
                value={conceptName}
                className="h-7 w-64 bg-background text-xs normal-case"
                aria-label={`Concept name for ${section.name}`}
                onChange={(event) => setConceptName(event.target.value)}
              />
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={`Save concept name for ${section.name}`}
                onClick={saveConcept}
              >
                <Check />
              </Button>
            </div>
          ) : (
            <div
              className={`sticky left-0 z-20 flex w-fit items-center gap-2 bg-muted ${hasHorizontalScroll ? "px-3" : "px-1"}`}
            >
              <span>{section.name}</span>
              {isAdmin && (
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`Rename concept ${section.name}`}
                  onClick={() => setIsEditingConcept(true)}
                >
                  <PencilLine />
                </Button>
              )}
            </div>
          )}
        </TableCell>
      </TableRow>
      {spaceSongs.map((spaceSong) => {
        const song = songsById.get(spaceSong.songId)
        const rowAssignments = assignmentsBySpaceSongId.get(spaceSong.id) ?? []

        return (
          <TableRow
            key={spaceSong.id}
            draggable={isAdmin}
            className={cn(
              isAdmin && "cursor-grab active:cursor-grabbing",
              // Shows which side the song will land on. Table cells cannot
              // carry a reliable border, so the rule is an inset shadow.
              dropTarget?.id === spaceSong.id &&
                (dropTarget.edge === "after"
                  ? "shadow-[inset_0_-2px_0_0_var(--primary)]"
                  : "shadow-[inset_0_2px_0_0_var(--primary)]")
            )}
            onDragStart={(event) => {
              if (!isAdmin) {
                return
              }
              event.dataTransfer.effectAllowed = "move"
              event.dataTransfer.setData("text/plain", spaceSong.id)
              setRowDragImage(event, song?.title ?? "Untitled song")
            }}
            onDragOver={(event) => {
              if (!isAdmin) {
                return
              }
              event.preventDefault()
              onDropTargetChange({
                id: spaceSong.id,
                edge: dropEdgeFor(event),
              })
            }}
            onDragLeave={() => {
              if (dropTarget?.id === spaceSong.id) {
                onDropTargetChange(null)
              }
            }}
            onDragEnd={() => onDropTargetChange(null)}
            onDrop={(event) => {
              if (!isAdmin) {
                return
              }
              event.preventDefault()
              onDropTargetChange(null)
              onMoveSong(
                event.dataTransfer.getData("text/plain"),
                section.id,
                spaceSong.id,
                dropEdgeFor(event)
              )
            }}
          >
            <TableCell className="text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                {isAdmin && <GripVertical className="size-3.5" />}
                {spaceSong.order}
              </span>
            </TableCell>
            <TableCell className="sticky left-0 z-10 bg-card whitespace-normal">
              <button
                type="button"
                className="text-left font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                onClick={() => onOpen(spaceSong.id)}
              >
                {song?.title ?? "Untitled song"}
              </button>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {song?.artist ?? "Artist not set"}
              </p>
            </TableCell>
            {roleColumns.map((column) => (
              <TableCell
                key={column.role}
                className="max-w-40 whitespace-normal"
              >
                <RoleSummary
                  spaceSong={spaceSong}
                  role={column.role}
                  assignments={rowAssignments}
                  membersById={membersById}
                />
              </TableCell>
            ))}
            <TableCell>{spaceSong.performanceTone || "—"}</TableCell>
            <TableCell>
              <ToneShift
                from={spaceSong.performanceTone}
                to={spaceSong.toneChange}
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
              <Badge variant={SONG_STATUS_VARIANTS[spaceSong.status]}>
                {SONG_STATUS_LABELS[spaceSong.status]}
              </Badge>
            </TableCell>
            <TableCell className="sticky right-0 z-10 bg-card">
              <div className="flex justify-end gap-1">
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Open details for ${song?.title ?? "song"}`}
                  title={isAdmin ? "Manage final song" : "View final song"}
                  onClick={() => onOpen(spaceSong.id)}
                >
                  {isAdmin ? <PencilLine /> : <Eye />}
                </Button>
                {isAdmin && (
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Remove ${song?.title ?? "song"}`}
                    title="Remove finalized song"
                    onClick={() => onDelete(spaceSong)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </TableCell>
          </TableRow>
        )
      })}
    </>
  )
}

interface RoleSummaryProps {
  spaceSong: SpaceSong
  role: MusicalRole
  assignments: Assignment[]
  membersById: Map<string, Member>
}

function RoleSummary({
  spaceSong,
  role,
  assignments,
  membersById,
}: RoleSummaryProps) {
  const requirements = spaceSong.requiredRoles.filter(
    (requirement) => requirement.role === role
  )

  if (requirements.length === 0) {
    return <span className="text-muted-foreground">—</span>
  }

  const requirementIds = new Set(
    requirements.map((requirement) => requirement.id)
  )
  const roleAssignments = assignments.filter((assignment) =>
    requirementIds.has(assignment.roleRequirementId)
  )

  if (roleAssignments.length === 0) {
    return <span className="font-medium text-warning-text">Unassigned</span>
  }

  return (
    <span className="text-xs">
      {roleAssignments
        .map((assignment) => {
          const memberName =
            membersById.get(assignment.memberId)?.name ?? "Unknown"
          return assignment.state === "suggested"
            ? `${memberName} (suggested)`
            : memberName
        })
        .join(", ")}
    </span>
  )
}
