import { Check, PencilLine, UsersRound } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import type { Member } from "@/domain/models"
import {
  MUSICAL_ROLES,
  MUSICAL_ROLE_LABELS,
  type MusicalRole,
} from "@/domain/roles"
import { memberUpdated } from "@/features/members/members-slice"
import { spaceUpdated } from "@/features/spaces/spaces-slice"
import { selectAllMembers } from "@/features/space-planning/selectors"

export function MembersList({
  spaceId,
  isAdmin,
  onAddMember,
  onEditMember,
}: {
  spaceId: string
  isAdmin: boolean
  onAddMember: () => void
  onEditMember: (memberId: string) => void
}) {
  const space = useAppSelector((state) => state.spaces.entities[spaceId])
  const allMembers = useAppSelector(selectAllMembers)
  const members = allMembers.filter((member) =>
    space?.memberIds.includes(member.id)
  )

  if (!space) {
    return <p className="text-sm text-muted-foreground">Space not found.</p>
  }

  return (
    <>
      {members.length ? (
        <div className="divide-y rounded-lg border">
          {members.map((member) => (
            <div
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-4 px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar className="size-9">
                  <AvatarFallback>{member.initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{member.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground capitalize">
                    {member.category}
                  </p>
                </div>
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap justify-start gap-1.5 md:justify-end">
                {member.capabilities.length ? (
                  member.capabilities.map((memberRole) => (
                    <Badge key={memberRole} variant="outline">
                      {MUSICAL_ROLE_LABELS[memberRole]}
                    </Badge>
                  ))
                ) : (
                  <span className="text-xs text-muted-foreground">
                    No roles assigned
                  </span>
                )}
              </div>
              {isAdmin && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onEditMember(member.id)}
                >
                  <PencilLine data-icon="inline-start" />
                  Edit roles
                </Button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed px-4 py-10 text-center">
          <UsersRound className="mx-auto size-5 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No members in this space</p>
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              className="mt-3"
              onClick={onAddMember}
            >
              Add member
            </Button>
          )}
        </div>
      )}
    </>
  )
}

export function MemberRoleEditor({
  spaceId,
  member,
  open,
  onOpenChange,
}: {
  spaceId: string
  member?: Member
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const allMembers = useAppSelector(selectAllMembers)
  const spaceMemberIds = useAppSelector(
    (state) => state.spaces.entities[spaceId]?.memberIds ?? []
  )
  const candidates = allMembers.filter(
    (candidate) => !spaceMemberIds.includes(candidate.id)
  )
  const [selectedMemberId, setSelectedMemberId] = useState(member?.id ?? "")
  const [memberQuery, setMemberQuery] = useState("")
  const [isMemberPickerOpen, setIsMemberPickerOpen] = useState(false)
  const memberPickerRef = useRef<HTMLDivElement>(null)
  const [roles, setRoles] = useState<MusicalRole[]>(member?.capabilities ?? [])
  const isEditing = Boolean(member)
  const selectedMember = isEditing
    ? member
    : allMembers.find((candidate) => candidate.id === selectedMemberId)
  const normalizedMemberQuery = memberQuery.trim().toLocaleLowerCase()
  const visibleCandidates = candidates.filter((candidate) =>
    `${candidate.name} ${candidate.category}`
      .toLocaleLowerCase()
      .includes(normalizedMemberQuery)
  )

  useEffect(() => {
    function closePicker(event: MouseEvent) {
      if (
        memberPickerRef.current &&
        !memberPickerRef.current.contains(event.target as Node)
      ) {
        setIsMemberPickerOpen(false)
      }
    }

    document.addEventListener("mousedown", closePicker)
    return () => document.removeEventListener("mousedown", closePicker)
  }, [])

  function toggleRole(role: MusicalRole) {
    setRoles((current) =>
      current.includes(role)
        ? current.filter((currentRole) => currentRole !== role)
        : [...current, role]
    )
  }

  function saveMember() {
    if (!selectedMember || roles.length === 0) return

    if (!isEditing) {
      dispatch(
        spaceUpdated({
          id: spaceId,
          changes: { memberIds: [...spaceMemberIds, selectedMember.id] },
        })
      )
    }
    dispatch(
      memberUpdated({ id: selectedMember.id, changes: { capabilities: roles } })
    )
    onOpenChange(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {isEditing ? "Edit member roles" : "Add member"}
          </SheetTitle>
          <SheetDescription>
            {isEditing
              ? "Update the roles this member can cover in the workspace."
              : "Choose a workspace member and assign their roles before adding them to this space."}
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-4 pb-4">
          <div className="grid gap-1.5">
            <p className="text-sm font-medium">Member</p>
            {member ? (
              <div className="flex items-center gap-2 rounded-lg border px-3 py-2">
                <Avatar className="size-7">
                  <AvatarFallback>{member.initials}</AvatarFallback>
                </Avatar>
                <span className="text-sm font-medium">{member.name}</span>
              </div>
            ) : candidates.length ? (
              <div ref={memberPickerRef} className="relative">
                <Input
                  value={
                    isMemberPickerOpen
                      ? memberQuery
                      : (selectedMember?.name ?? "")
                  }
                  placeholder="Search workspace members"
                  aria-label="Search workspace members"
                  aria-controls="space-member-candidate-list"
                  aria-expanded={isMemberPickerOpen}
                  onChange={(event) => {
                    setMemberQuery(event.target.value)
                    setSelectedMemberId("")
                    setIsMemberPickerOpen(true)
                  }}
                  onFocus={() => {
                    setMemberQuery("")
                    setIsMemberPickerOpen(true)
                  }}
                />
                {isMemberPickerOpen && (
                  <div
                    id="space-member-candidate-list"
                    className="absolute z-20 mt-2 grid max-h-64 w-full animate-in gap-1 overflow-y-auto rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-lg duration-150 fade-in-0 slide-in-from-top-1"
                  >
                    <p className="px-2 py-1 text-xs text-muted-foreground">
                      {normalizedMemberQuery
                        ? "Matching workspace members"
                        : "Available workspace members"}
                    </p>
                    {visibleCandidates.length ? (
                      visibleCandidates.map((candidate) => (
                        <button
                          key={candidate.id}
                          type="button"
                          className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent"
                          onClick={() => {
                            setSelectedMemberId(candidate.id)
                            setMemberQuery("")
                            setIsMemberPickerOpen(false)
                          }}
                        >
                          <Avatar className="size-7">
                            <AvatarFallback>
                              {candidate.initials}
                            </AvatarFallback>
                          </Avatar>
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {candidate.name}
                          </span>
                          <span className="text-xs text-muted-foreground capitalize">
                            {candidate.category}
                          </span>
                          {selectedMemberId === candidate.id && (
                            <Check className="size-4 text-primary" />
                          )}
                        </button>
                      ))
                    ) : (
                      <p className="px-2 py-3 text-sm text-muted-foreground">
                        No workspace members match this search.
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
                Every workspace member is already in this space.
              </p>
            )}
          </div>

          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Roles</legend>
            <p className="text-xs text-muted-foreground">
              Select every part this member can take in a rehearsal.
            </p>
            <div className="flex flex-wrap gap-2">
              {MUSICAL_ROLES.map((role) => {
                const selected = roles.includes(role)
                return (
                  <Button
                    key={role}
                    type="button"
                    size="sm"
                    variant={selected ? "secondary" : "outline"}
                    aria-pressed={selected}
                    onClick={() => toggleRole(role)}
                  >
                    {MUSICAL_ROLE_LABELS[role]}
                  </Button>
                )
              })}
            </div>
          </fieldset>
        </div>
        <SheetFooter className="-mx-0 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!selectedMember || roles.length === 0}
            onClick={saveMember}
          >
            {isEditing ? "Save roles" : "Add member"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
