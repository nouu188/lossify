import { ExternalLink, Plus, Save, Trash2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { useNavigate } from "react-router-dom"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { RoleIcon } from "@/components/shared/role-badge"
import { SongPreview } from "@/components/shared/song-preview"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Assignment, RoleRequirement } from "@/domain/models"
import {
  MUSICAL_ROLES,
  MUSICAL_ROLE_LABELS,
  type MusicalRole,
} from "@/domain/roles"
import { SONG_STATUS_LABELS, SONG_STATUS_VARIANTS } from "@/domain/statuses"
import { songSpectrumColor } from "@/pages/spaces/space/components/activity/shared"
import {
  assignmentAdded,
  assignmentRemoved,
  assignmentUpdated,
  spaceSongUpdated,
} from "@/features/space-planning/planning-slice"
import {
  selectAllAssignments,
  selectAllMembers,
  selectRankedCandidates,
} from "@/features/space-planning/selectors"
import { songUpdated } from "@/features/song-catalog/catalog-slice"

interface SongDraft {
  title: string
  artist: string
  youtubeUrl: string
  performanceTone: string
  toneChange: string
  googleDocUrl: string
}

interface SpaceSongDetailDialogProps {
  spaceId: string
  spaceSongId?: string
}

export function SpaceSongDetailDialog({
  spaceId,
  spaceSongId,
}: SpaceSongDetailDialogProps) {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const role = useAppSelector((state) => state.session.role)
  const currentUserId = useAppSelector((state) => state.session.currentUserId)
  const spaceSong = useAppSelector((state) =>
    spaceSongId ? state.planning.spaceSongs.entities[spaceSongId] : undefined
  )
  const song = useAppSelector((state) =>
    spaceSong ? state.catalog.entities[spaceSong.songId] : undefined
  )
  const assignments = useAppSelector(selectAllAssignments)
  const draftKey = `${spaceSong?.id ?? "none"}:${song?.updatedAt ?? "none"}`
  const initialDraft: SongDraft = {
    title: song?.title ?? "",
    artist: song?.artist ?? "",
    youtubeUrl: song?.youtubeUrl ?? "",
    performanceTone: spaceSong?.performanceTone ?? "",
    toneChange: spaceSong?.toneChange ?? "",
    googleDocUrl: spaceSong?.googleDocUrl ?? "",
  }
  const [draftOverride, setDraftOverride] = useState<{
    key: string
    value: SongDraft
  } | null>(null)
  const draft =
    draftOverride?.key === draftKey ? draftOverride.value : initialDraft

  if (!spaceSong || !song) {
    return null
  }

  const selectedSpaceSong = spaceSong
  const selectedSong = song

  const isEditable = role === "admin"
  const songAssignments = assignments.filter(
    (assignment) => assignment.spaceSongId === selectedSpaceSong.id
  )

  function closeDialog() {
    void navigate(`/app/spaces/${spaceId}/songs`)
  }

  function updateDraft(field: keyof SongDraft, value: string) {
    setDraftOverride({
      key: draftKey,
      value: { ...draft, [field]: value },
    })
  }

  function saveChanges() {
    if (!isEditable) {
      return
    }

    dispatch(
      songUpdated({
        id: selectedSong.id,
        changes: {
          title: draft.title.trim() || selectedSong.title,
          artist: draft.artist.trim() || selectedSong.artist,
          youtubeUrl: draft.youtubeUrl.trim() || undefined,
        },
      })
    )
    dispatch(
      spaceSongUpdated({
        id: selectedSpaceSong.id,
        changes: {
          performanceTone: draft.performanceTone.trim() || undefined,
          toneChange: draft.toneChange.trim() || undefined,
          googleDocUrl: draft.googleDocUrl.trim() || undefined,
        },
      })
    )
    toast.add({
      type: "success",
      title: "Finalized song updated",
      description: `${selectedSong.title} was saved.`,
    })
    closeDialog()
  }

  function updateRequirementRole(
    roleRequirementId: string,
    nextRole: MusicalRole
  ) {
    dispatch(
      spaceSongUpdated({
        id: selectedSpaceSong.id,
        changes: {
          requiredRoles: selectedSpaceSong.requiredRoles.map((requirement) =>
            requirement.id === roleRequirementId
              ? { ...requirement, role: nextRole }
              : requirement
          ),
        },
      })
    )
    songAssignments
      .filter(
        (assignment) => assignment.roleRequirementId === roleRequirementId
      )
      .forEach((assignment) =>
        dispatch(
          assignmentUpdated({ id: assignment.id, changes: { role: nextRole } })
        )
      )
    toast.add({
      type: "success",
      title: "Role updated",
      description: "The role and its assignments were updated.",
    })
  }

  function addRoleRequirement() {
    const roleIds = new Set(
      selectedSpaceSong.requiredRoles.map((requirement) => requirement.id)
    )
    let slot = 1
    let roleRequirementId = `${selectedSpaceSong.id}-role-${slot}`
    while (roleIds.has(roleRequirementId)) {
      slot += 1
      roleRequirementId = `${selectedSpaceSong.id}-role-${slot}`
    }

    dispatch(
      spaceSongUpdated({
        id: selectedSpaceSong.id,
        changes: {
          requiredRoles: [
            ...selectedSpaceSong.requiredRoles,
            { id: roleRequirementId, role: "vocal" },
          ],
        },
      })
    )
    toast.add({
      type: "success",
      title: "Role added",
      description: "A new vocal role is ready to assign.",
    })
  }

  function removeRoleRequirement(roleRequirementId: string) {
    songAssignments
      .filter(
        (assignment) => assignment.roleRequirementId === roleRequirementId
      )
      .forEach((assignment) => dispatch(assignmentRemoved(assignment.id)))
    dispatch(
      spaceSongUpdated({
        id: selectedSpaceSong.id,
        changes: {
          requiredRoles: selectedSpaceSong.requiredRoles.filter(
            (requirement) => requirement.id !== roleRequirementId
          ),
        },
      })
    )
    toast.add({
      type: "success",
      title: "Role removed",
      description: "The role and its assignments were removed.",
    })
  }

  function updateRoleAssignment(
    requirement: RoleRequirement,
    roleAssignments: Assignment[],
    memberId?: string
  ) {
    if (!memberId) {
      roleAssignments.forEach((assignment) =>
        dispatch(assignmentRemoved(assignment.id))
      )
      if (roleAssignments.length > 0) {
        toast.add({
          type: "success",
          title: "Assignment removed",
          description: "The member is no longer assigned.",
        })
      }
      return
    }

    const [currentAssignment, ...duplicateAssignments] = roleAssignments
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
        id: `assignment-${selectedSpaceSong.id}-${requirement.id}-${memberId}`,
        spaceSongId: selectedSpaceSong.id,
        roleRequirementId: requirement.id,
        role: requirement.role,
        memberId,
        state: "confirmed",
        createdByMemberId: currentUserId,
        createdAt: selectedSpaceSong.updatedAt,
      })
    )
    toast.add({
      type: "success",
      title: "Member assigned",
      description: "The role is now assigned to a member.",
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="max-w-2xl gap-5">
        <DialogHeader>
          <div className="flex items-start justify-between gap-3 pr-8">
            <div>
              <DialogTitle>{selectedSong.title}</DialogTitle>
              <DialogDescription>
                {isEditable
                  ? "Manage the finalized show entry and its confirmed assignments."
                  : "Final songs are read-only. A show manager maintains this lineup."}
              </DialogDescription>
            </div>
            <Badge variant={SONG_STATUS_VARIANTS[selectedSpaceSong.status]}>
              {SONG_STATUS_LABELS[selectedSpaceSong.status]}
            </Badge>
          </div>
        </DialogHeader>

        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2">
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
                placeholder="For example: C"
                disabled={!isEditable}
                onChange={(event) =>
                  updateDraft("performanceTone", event.target.value)
                }
              />
            </Field>
            <Field label="Lên tone">
              <Input
                value={draft.toneChange}
                placeholder="For example: D"
                disabled={!isEditable}
                onChange={(event) =>
                  updateDraft("toneChange", event.target.value)
                }
              />
            </Field>
            <Field label="YouTube link" className="sm:col-span-2">
              <Input
                value={draft.youtubeUrl}
                placeholder="Paste a YouTube link"
                disabled={!isEditable}
                onChange={(event) =>
                  updateDraft("youtubeUrl", event.target.value)
                }
              />
            </Field>
          </section>

          {selectedSong.youtubeUrl && (
            <SongPreview
              title={selectedSong.title}
              artist={selectedSong.artist}
              youtubeUrl={selectedSong.youtubeUrl}
              durationSeconds={selectedSong.durationSeconds}
              accentColor={songSpectrumColor(selectedSpaceSong.id)}
            />
          )}

          {/* Chart and lyrics belong to this show's version of the song, so the
              link lives on the finalized entry and not in the picking pool. */}
          <section>
            <div className="mt-3">
              <Field label="Source link">
                <div className="flex gap-2">
                  <Input
                    value={draft.googleDocUrl}
                    placeholder="Paste a Source link"
                    disabled={!isEditable}
                    onChange={(event) =>
                      updateDraft("googleDocUrl", event.target.value)
                    }
                  />
                  {selectedSpaceSong.googleDocUrl && (
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label={`Open the Google Doc for ${selectedSong.title} in a new tab`}
                      render={
                        <a
                          href={selectedSpaceSong.googleDocUrl}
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
          </section>

          <section>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-medium">Roles and assignments</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Each role slot can be unassigned or linked to one member.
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
              {selectedSpaceSong.requiredRoles.map((requirement) => {
                const roleAssignments = songAssignments.filter(
                  (assignment) =>
                    assignment.roleRequirementId === requirement.id
                )

                return (
                  <RoleAssignmentEditor
                    key={requirement.id}
                    spaceId={spaceId}
                    requirement={requirement}
                    assignments={roleAssignments}
                    isEditable={isEditable}
                    onRoleChange={(nextRole) =>
                      updateRequirementRole(requirement.id, nextRole)
                    }
                    onAssignmentChange={(memberId) =>
                      updateRoleAssignment(
                        requirement,
                        roleAssignments,
                        memberId
                      )
                    }
                    onRemoveRole={() => removeRoleRequirement(requirement.id)}
                  />
                )
              })}
              {selectedSpaceSong.requiredRoles.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No roles added yet.
                </p>
              )}
            </div>
          </section>
        </div>

        <DialogFooter className="border-t pt-4">
          <Button type="button" variant="outline" onClick={closeDialog}>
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

export function RoleAssignmentEditor({
  spaceId,
  requirement,
  assignments,
  isEditable,
  onRoleChange,
  onAssignmentChange,
  onRemoveRole,
}: {
  spaceId: string
  requirement: RoleRequirement
  assignments: Assignment[]
  isEditable: boolean
  onRoleChange: (role: MusicalRole) => void
  onAssignmentChange: (memberId?: string) => void
  onRemoveRole: () => void
}) {
  const [query, setQuery] = useState("")
  const [isCandidateListOpen, setIsCandidateListOpen] = useState(false)
  const candidatePickerRef = useRef<HTMLDivElement>(null)
  const members = useAppSelector(selectAllMembers)
  const allAssignments = useAppSelector(selectAllAssignments)
  const rankedCandidates = useAppSelector((state) =>
    selectRankedCandidates(state, spaceId, requirement.role)
  )
  const spaceMemberIds = useAppSelector(
    (state) => state.spaces.entities[spaceId]?.memberIds ?? []
  )
  const memberNames = new Map(members.map((member) => [member.id, member.name]))
  const assignedMemberName = assignments[0]
    ? memberNames.get(assignments[0].memberId)
    : undefined
  const normalizedQuery = query.trim().toLocaleLowerCase("vi")
  const suggestedCandidates = rankedCandidates.filter((member) =>
    spaceMemberIds.includes(member.id)
  )
  const visibleCandidates = (
    normalizedQuery
      ? rankedCandidates.filter((member) => {
          const searchableValue = [
            member.name,
            ...member.capabilities.map(
              (capability) => MUSICAL_ROLE_LABELS[capability]
            ),
          ]
            .join(" ")
            .toLocaleLowerCase("vi")
          return searchableValue.includes(normalizedQuery)
        })
      : suggestedCandidates
  ).slice(0, normalizedQuery ? 8 : 3)

  useEffect(() => {
    if (!isCandidateListOpen) {
      return
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !candidatePickerRef.current?.contains(event.target)
      ) {
        setIsCandidateListOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsCandidateListOpen(false)
      }
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [isCandidateListOpen])

  return (
    <div className="space-y-3 px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        {isEditable ? (
          <label className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Role
            </span>
            <Select
              value={requirement.role}
              onValueChange={(value) => {
                if (value) {
                  onRoleChange(value as MusicalRole)
                }
              }}
            >
              <SelectTrigger aria-label="Role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MUSICAL_ROLES.map((role) => (
                  <SelectItem key={role} value={role}>
                    <span className="flex items-center gap-2">
                      <RoleIcon role={role} className="size-3.5" />
                      {MUSICAL_ROLE_LABELS[role]}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        ) : (
          <p className="flex items-center gap-2 text-sm font-medium">
            <RoleIcon role={requirement.role} className="size-4" />
            {MUSICAL_ROLE_LABELS[requirement.role]}
          </p>
        )}
        <Badge variant={assignments.length > 0 ? "secondary" : "outline"}>
          {assignments.length > 0 ? "Assigned" : "Unassigned"}
        </Badge>
      </div>

      {isEditable && (
        <div ref={candidatePickerRef} className="relative">
          <div className="flex gap-2">
            <Input
              value={isCandidateListOpen ? query : (assignedMemberName ?? "")}
              placeholder={
                assignedMemberName
                  ? "Search to change assignment"
                  : `Assign ${MUSICAL_ROLE_LABELS[requirement.role]} member`
              }
              aria-label={`Search members for ${MUSICAL_ROLE_LABELS[requirement.role]}`}
              aria-controls={`candidate-list-${requirement.id}`}
              aria-expanded={isCandidateListOpen}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => {
                setQuery("")
                setIsCandidateListOpen(true)
              }}
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={`Remove ${MUSICAL_ROLE_LABELS[requirement.role]} role`}
              onClick={onRemoveRole}
            >
              <Trash2 />
            </Button>
          </div>
          {isCandidateListOpen && (
            <div
              id={`candidate-list-${requirement.id}`}
              className="absolute right-10 left-0 z-20 mt-2 grid max-h-80 animate-in gap-1 overflow-y-auto rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-lg duration-150 fade-in-0 slide-in-from-top-1"
            >
              <div className="flex items-center justify-between gap-3 px-2 py-1 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {normalizedQuery ? "Matching members" : "Suggested members"}
                </span>
                <span>
                  {normalizedQuery
                    ? "By role and search"
                    : "Already in this space"}
                </span>
              </div>
              <div className="grid gap-1">
                {visibleCandidates.map((member) => {
                  const workload = allAssignments.filter(
                    (assignment) => assignment.memberId === member.id
                  ).length
                  const capabilityLabels = member.capabilities
                    .map((capability) => MUSICAL_ROLE_LABELS[capability])
                    .join(" · ")

                  return (
                    <Button
                      key={member.id}
                      type="button"
                      variant="ghost"
                      className="h-auto min-h-12 justify-between gap-3 px-2 py-2 text-left hover:bg-muted"
                      onClick={() => {
                        onAssignmentChange(member.id)
                        setQuery("")
                        setIsCandidateListOpen(false)
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar size="sm">
                          <AvatarFallback>
                            {member.name.charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">
                            {member.name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {capabilityLabels}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {spaceMemberIds.includes(member.id)
                          ? `In space · ${workload} songs`
                          : `${workload} songs`}
                      </span>
                    </Button>
                  )
                })}
                {visibleCandidates.length === 0 && (
                  <p className="rounded-md border border-dashed px-3 py-3 text-xs text-muted-foreground">
                    No available member matches this role.
                  </p>
                )}
                <div className="mx-2 border-t" />
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto min-h-11 justify-between gap-3 px-2 py-2 text-left hover:bg-muted"
                  onClick={() => {
                    onAssignmentChange()
                    setQuery("")
                    setIsCandidateListOpen(false)
                  }}
                >
                  <span className="text-sm font-medium">Unassigned</span>
                  <span className="text-xs text-muted-foreground">
                    Clear member
                  </span>
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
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
