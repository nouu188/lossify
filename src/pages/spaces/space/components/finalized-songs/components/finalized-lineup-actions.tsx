import { Plus } from "lucide-react"
import { useState } from "react"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { Button } from "@/components/ui/button"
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
import { songAdded } from "@/features/song-catalog/catalog-slice"
import {
  sectionAdded,
  spaceSongAdded,
} from "@/features/space-planning/planning-slice"
import { selectSpaceSongs } from "@/features/space-planning/selectors"
import { createUniqueId } from "@/shared/lib/create-unique-id"

export function FinalizedLineupActions({ spaceId }: { spaceId: string }) {
  const dispatch = useAppDispatch()
  const workspaceId = useAppSelector(
    (state) => state.workspace.activeWorkspaceId
  )
  const currentUserId = useAppSelector((state) => state.session.currentUserId)
  const sections = useAppSelector((state) =>
    state.planning.sections.ids
      .map((id) => state.planning.sections.entities[id])
      .filter((section) => section?.spaceId === spaceId)
      .sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0))
  )
  const spaceSongs = useAppSelector((state) => selectSpaceSongs(state, spaceId))
  const songIds = useAppSelector((state) => state.catalog.ids)
  const sectionIds = useAppSelector((state) => state.planning.sections.ids)
  const [isConceptOpen, setIsConceptOpen] = useState(false)
  const [isSongOpen, setIsSongOpen] = useState(false)
  const [conceptName, setConceptName] = useState("")
  const [songTitle, setSongTitle] = useState("")
  const [songArtist, setSongArtist] = useState("")
  const [songSource, setSongSource] = useState("")
  const [songTone, setSongTone] = useState("")
  const [targetSectionId, setTargetSectionId] = useState("")

  const availableSections = sections.filter(
    (section): section is NonNullable<typeof section> => Boolean(section)
  )

  function addConcept() {
    const name = conceptName.trim()
    if (!name) return

    dispatch(
      sectionAdded({
        id: createUniqueId("section", name, sectionIds),
        spaceId,
        name,
        order:
          Math.max(0, ...availableSections.map((section) => section.order)) + 1,
      })
    )
    setConceptName("")
    setIsConceptOpen(false)
    toast.add({
      type: "success",
      title: "Concept created",
      description: `${name} is ready for finalized songs.`,
    })
  }

  function addSong() {
    const title = songTitle.trim()
    const sectionId = targetSectionId || availableSections[0]?.id
    if (!title || !sectionId) return

    const timestamp = new Date().toISOString()
    const songId = createUniqueId("song", title, songIds)
    dispatch(
      songAdded({
        id: songId,
        workspaceId,
        title,
        artist: songArtist.trim() || "Unknown",
        youtubeUrl: songSource.trim() || undefined,
        defaultTone: songTone.trim() || undefined,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
    )
    dispatch(
      spaceSongAdded({
        id: `space-song-${songId}`,
        spaceId,
        songId,
        sectionId,
        order: spaceSongs.length + 1,
        performanceTone: songTone.trim() || undefined,
        status: "confirmed",
        requiredRoles: [],
        submittedByMemberId: currentUserId,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
    )
    setSongTitle("")
    setSongArtist("")
    setSongSource("")
    setSongTone("")
    setTargetSectionId("")
    setIsSongOpen(false)
    toast.add({
      type: "success",
      title: "Finalized song added",
      description: `${title} was added to the lineup.`,
    })
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setIsConceptOpen(true)}
        >
          <Plus data-icon="inline-start" />
          Add concept
        </Button>
        <Button type="button" size="sm" onClick={() => setIsSongOpen(true)}>
          <Plus data-icon="inline-start" />
          Add song
        </Button>
      </div>

      <Dialog open={isConceptOpen} onOpenChange={setIsConceptOpen}>
        <DialogContent className="max-w-lg gap-5">
          <DialogHeader>
            <DialogTitle>Add concept</DialogTitle>
            <DialogDescription>
              Concepts group the finalized setlist into show segments.
            </DialogDescription>
          </DialogHeader>
          <div>
            <label>
              <span className="mb-1.5 block text-sm font-medium">
                Concept name
              </span>
              <Input
                value={conceptName}
                autoFocus
                onChange={(event) => setConceptName(event.target.value)}
              />
            </label>
          </div>
          <DialogFooter className="border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsConceptOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!conceptName.trim()}
              onClick={addConcept}
            >
              Add concept
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isSongOpen} onOpenChange={setIsSongOpen}>
        <DialogContent className="max-w-lg gap-5">
          <DialogHeader>
            <DialogTitle>Add finalized song</DialogTitle>
            <DialogDescription>
              Add a song directly to a concept in the finalized lineup.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <label>
              <span className="mb-1.5 block text-sm font-medium">
                Song title
              </span>
              <Input
                value={songTitle}
                autoFocus
                onChange={(event) => setSongTitle(event.target.value)}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-medium">Artist</span>
              <Input
                value={songArtist}
                placeholder="Optional"
                onChange={(event) => setSongArtist(event.target.value)}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-medium">Concept</span>
              {availableSections.length ? (
                <Select
                  value={targetSectionId || availableSections[0]?.id}
                  onValueChange={(value) => value && setTargetSectionId(value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableSections.map((section) => (
                      <SelectItem key={section.id} value={section.id}>
                        {section.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
                  Add a concept first.
                </p>
              )}
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-medium">
                YouTube source
              </span>
              <Input
                value={songSource}
                placeholder="https://youtube.com/..."
                onChange={(event) => setSongSource(event.target.value)}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-medium">Tone</span>
              <Input
                value={songTone}
                placeholder="For example: C"
                onChange={(event) => setSongTone(event.target.value)}
              />
            </label>
          </div>
          <DialogFooter className="border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsSongOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!songTitle.trim() || !availableSections.length}
              onClick={addSong}
            >
              <Plus data-icon="inline-start" />
              Add finalized song
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
