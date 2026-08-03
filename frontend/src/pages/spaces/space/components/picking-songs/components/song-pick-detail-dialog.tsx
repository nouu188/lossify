import { ExternalLink, Plus, Save } from "lucide-react"
import { type ReactNode, useState } from "react"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Assignment, RoleRequirement, SongPick } from "@/domain/models"
import { MUSICAL_ROLES, type MusicalRole } from "@/domain/roles"
import { songUpdated } from "@/features/song-catalog/catalog-slice"
import { songPickUpdated } from "@/features/song-picking/picking-slice"
import { selectAllAssignments } from "@/features/space-planning/selectors"
import {
  assignmentAdded,
  assignmentRemoved,
  assignmentUpdated,
  spaceSongUpdated,
} from "@/features/space-planning/planning-slice"
import { RoleAssignmentEditor } from "@/pages/spaces/space/components/finalized-songs/components"

export function SongPickDetailDialog({
  pick,
  open,
  onOpenChange,
}: {
  pick: SongPick
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const role = useAppSelector((state) => state.session.role)
  const currentUserId = useAppSelector((state) => state.session.currentUserId)
  const currentPick = useAppSelector(
    (state) => state.picking.entities[pick.id] ?? pick
  )
  const song = useAppSelector(
    (state) => state.catalog.entities[currentPick.songId]
  )
  const finalizedSong = useAppSelector(
    (state) =>
      state.planning.spaceSongs.entities[`space-song-${currentPick.id}`]
  )
  const assignments = useAppSelector(selectAllAssignments)
  const [draft, setDraft] = useState({
    title: song?.title ?? "",
    artist: song?.artist ?? "",
    youtubeUrl: song?.youtubeUrl ?? "",
    performanceTone: currentPick.performanceTone ?? "",
    toneChange: currentPick.toneChange ?? "",
  })
  const isEditable = role === "admin"
  const candidateSpaceSongId = `space-song-${currentPick.id}`
  const requiredRoles =
    currentPick.requiredRoles ?? finalizedSong?.requiredRoles ?? []
  const roleAssignments = assignments.filter(
    (assignment) => assignment.spaceSongId === candidateSpaceSongId
  )

  if (!song) return null

  function updateDraft(field: keyof typeof draft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  function saveChanges() {
    if (!isEditable) return

    dispatch(
      songUpdated({
        id: song.id,
        changes: {
          title: draft.title.trim() || song.title,
          artist: draft.artist.trim() || song.artist,
          youtubeUrl: draft.youtubeUrl.trim() || undefined,
        },
      })
    )
    dispatch(
      songPickUpdated({
        id: currentPick.id,
        changes: {
          performanceTone: draft.performanceTone.trim() || undefined,
          toneChange: draft.toneChange.trim() || undefined,
        },
      })
    )
    if (finalizedSong) {
      dispatch(
        spaceSongUpdated({
          id: finalizedSong.id,
          changes: {
            performanceTone: draft.performanceTone.trim() || undefined,
            toneChange: draft.toneChange.trim() || undefined,
          },
        })
      )
    }
    toast.add({
      type: "success",
      title: "Song candidate updated",
      description: `${song.title} was saved.`,
    })
    onOpenChange(false)
  }

  function updateRequiredRoles(nextRoles: RoleRequirement[]) {
    dispatch(
      songPickUpdated({
        id: currentPick.id,
        changes: { requiredRoles: nextRoles },
      })
    )
    if (finalizedSong) {
      dispatch(
        spaceSongUpdated({
          id: finalizedSong.id,
          changes: { requiredRoles: nextRoles },
        })
      )
    }
    toast.add({
      type: "success",
      title: "Role updated",
      description: "The role and its assignments were updated.",
    })
  }

  function updateRequirementRole(requirementId: string, nextRole: MusicalRole) {
    updateRequiredRoles(
      requiredRoles.map((requirement) =>
        requirement.id === requirementId
          ? { ...requirement, role: nextRole }
          : requirement
      )
    )
    roleAssignments
      .filter((assignment) => assignment.roleRequirementId === requirementId)
      .forEach((assignment) =>
        dispatch(
          assignmentUpdated({ id: assignment.id, changes: { role: nextRole } })
        )
      )
  }

  function addRoleRequirement() {
    const roleIds = new Set(requiredRoles.map((requirement) => requirement.id))
    let slot = 1
    let requirementId = `${candidateSpaceSongId}-role-${slot}`
    while (roleIds.has(requirementId)) {
      slot += 1
      requirementId = `${candidateSpaceSongId}-role-${slot}`
    }
    updateRequiredRoles([
      ...requiredRoles,
      { id: requirementId, role: MUSICAL_ROLES[0] },
    ])
    toast.add({
      type: "success",
      title: "Role added",
      description: "A new role is ready to assign.",
    })
  }

  function removeRoleRequirement(requirementId: string) {
    roleAssignments
      .filter((assignment) => assignment.roleRequirementId === requirementId)
      .forEach((assignment) => dispatch(assignmentRemoved(assignment.id)))
    updateRequiredRoles(
      requiredRoles.filter((requirement) => requirement.id !== requirementId)
    )
    toast.add({
      type: "success",
      title: "Role removed",
      description: "The role and its assignments were removed.",
    })
  }

  function updateRoleAssignment(
    requirement: RoleRequirement,
    assignmentsForRequirement: Assignment[],
    memberId?: string
  ) {
    if (!memberId) {
      assignmentsForRequirement.forEach((assignment) =>
        dispatch(assignmentRemoved(assignment.id))
      )
      if (assignmentsForRequirement.length > 0) {
        toast.add({
          type: "success",
          title: "Assignment removed",
          description: "The member is no longer assigned.",
        })
      }
      return
    }

    const [currentAssignment, ...duplicateAssignments] =
      assignmentsForRequirement
    duplicateAssignments.forEach((assignment) =>
      dispatch(assignmentRemoved(assignment.id))
    )

    if (currentAssignment) {
      dispatch(
        assignmentUpdated({
          id: currentAssignment.id,
          changes: { memberId, role: requirement.role, state: "confirmed" },
        })
      )
      toast.add({
        type: "success",
        title: "Assignment updated",
        description: "The member assignment was updated.",
      })
      return
    }

    dispatch(
      assignmentAdded({
        id: `assignment-${candidateSpaceSongId}-${requirement.id}-${memberId}`,
        spaceSongId: candidateSpaceSongId,
        roleRequirementId: requirement.id,
        role: requirement.role,
        memberId,
        state: "confirmed",
        createdByMemberId: currentUserId,
        createdAt: currentPick.updatedAt,
      })
    )
    toast.add({
      type: "success",
      title: "Member assigned",
      description: "The role is now assigned to a member.",
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl gap-5">
        <DialogHeader>
          <div className="flex items-start justify-between gap-3 pr-8">
            <div>
              <DialogTitle>{song.title}</DialogTitle>
              <DialogDescription>
                {isEditable
                  ? "Update this candidate before it moves into the finalized lineup."
                  : "Song candidates are read-only. A show manager maintains this pool."}
              </DialogDescription>
            </div>
            <Badge
              variant={currentPick.status === "selected" ? "success" : "info"}
            >
              {currentPick.status === "selected" ? "Finalized" : "Open"}
            </Badge>
          </div>
        </DialogHeader>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Song title">
              <Input
                value={draft.title}
                disabled={!isEditable}
                onChange={(event) => updateDraft("title", event.target.value)}
              />
            </Field>
            <Field label="Artist">
              <Input
                value={draft.artist}
                disabled={!isEditable}
                onChange={(event) => updateDraft("artist", event.target.value)}
              />
            </Field>
            <Field label="Tone">
              <Input
                value={draft.performanceTone}
                disabled={!isEditable}
                placeholder="For example: C"
                onChange={(event) =>
                  updateDraft("performanceTone", event.target.value)
                }
              />
            </Field>
            <Field label="Lên tone">
              <Input
                value={draft.toneChange}
                disabled={!isEditable}
                placeholder="For example: D"
                onChange={(event) =>
                  updateDraft("toneChange", event.target.value)
                }
              />
            </Field>
            <Field label="YouTube source" className="sm:col-span-2">
              <div className="flex gap-2">
                <Input
                  value={draft.youtubeUrl}
                  disabled={!isEditable}
                  placeholder="Paste a YouTube link"
                  onChange={(event) =>
                    updateDraft("youtubeUrl", event.target.value)
                  }
                />
                {song.youtubeUrl && (
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Open song source"
                    render={
                      <a
                        href={song.youtubeUrl}
                        target="_blank"
                        rel="noreferrer"
                      />
                    }
                  >
                    <ExternalLink />
                  </Button>
                )}
              </div>
            </Field>
          </div>

          <section>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-medium">Roles and assignments</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Set the role slots and members now; they carry into the
                  finalized lineup.
                </p>
              </div>
              {isEditable && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addRoleRequirement}
                >
                  <Plus data-icon="inline-start" />
                  Add role
                </Button>
              )}
            </div>
            <div className="mt-3 divide-y rounded-lg border">
              {requiredRoles.map((requirement) => {
                const assignmentsForRequirement = roleAssignments.filter(
                  (assignment) =>
                    assignment.roleRequirementId === requirement.id
                )

                return (
                  <RoleAssignmentEditor
                    key={requirement.id}
                    spaceId={currentPick.spaceId}
                    requirement={requirement}
                    assignments={assignmentsForRequirement}
                    isEditable={isEditable}
                    onRoleChange={(nextRole) =>
                      updateRequirementRole(requirement.id, nextRole)
                    }
                    onAssignmentChange={(memberId) =>
                      updateRoleAssignment(
                        requirement,
                        assignmentsForRequirement,
                        memberId
                      )
                    }
                    onRemoveRole={() => removeRoleRequirement(requirement.id)}
                  />
                )
              })}
              {requiredRoles.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No roles added yet.
                </p>
              )}
            </div>
          </section>
        </div>
        <DialogFooter className="border-t pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {isEditable && (
            <Button type="button" onClick={saveChanges}>
              <Save data-icon="inline-start" />
              Save changes
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={className}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
    </label>
  )
}
