import { zodResolver } from "@hookform/resolvers/zod"
import { Plus } from "lucide-react"
import { useForm } from "react-hook-form"
import type { ReactNode } from "react"
import { z } from "zod"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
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
import { songPickAdded } from "@/features/song-picking/picking-slice"
import { songAdded } from "@/features/song-catalog/catalog-slice"
import { createUniqueId } from "@/shared/lib/create-unique-id"

const addSongSchema = z.object({
  title: z.string().trim().min(1, "Enter a song title."),
  artist: z.string().trim(),
  youtubeUrl: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^https?:\/\//i.test(value),
      "Enter a valid source URL."
    ),
  tone: z.string().trim(),
})

type AddSongValues = z.infer<typeof addSongSchema>

interface AddSongPickDialogProps {
  spaceId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function AddSongPickDialog({
  spaceId,
  open,
  onOpenChange,
}: AddSongPickDialogProps) {
  const dispatch = useAppDispatch()
  const currentUserId = useAppSelector((state) => state.session.currentUserId)
  const workspaceId = useAppSelector(
    (state) => state.workspace.activeWorkspaceId
  )
  const songIds = useAppSelector((state) => state.catalog.ids)
  const pickIds = useAppSelector((state) => state.picking.ids)
  const form = useForm<AddSongValues>({
    resolver: zodResolver(addSongSchema),
    defaultValues: {
      title: "",
      artist: "",
      youtubeUrl: "",
      tone: "",
    },
  })

  function submit(values: AddSongValues) {
    const songId = createUniqueId("song", values.title, songIds)
    const pickId = createUniqueId("song-pick", values.title, pickIds)
    const timestamp = "2026-08-02T00:00:00.000Z"

    dispatch(
      songAdded({
        id: songId,
        workspaceId,
        title: values.title,
        artist: values.artist || "Unknown",
        youtubeUrl: values.youtubeUrl || undefined,
        defaultTone: values.tone || undefined,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
    )
    dispatch(
      songPickAdded({
        id: pickId,
        spaceId,
        songId,
        performanceTone: values.tone || undefined,
        status: "open",
        submittedByMemberId: currentUserId,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
    )
    form.reset()
    onOpenChange(false)
    toast.add({
      type: "success",
      title: "Song proposed",
      description: `${values.title} was added to the picking pool.`,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-5">
        <DialogHeader>
          <DialogTitle>Propose a song</DialogTitle>
          <DialogDescription>
            Add a song to this space’s picking pool. A show manager can later
            finalize it into a concept.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={form.handleSubmit(submit)}>
          <FormField
            label="Song title"
            error={form.formState.errors.title?.message}
          >
            <Input {...form.register("title")} autoFocus />
          </FormField>
          <FormField
            label="Artist"
            error={form.formState.errors.artist?.message}
          >
            <Input {...form.register("artist")} placeholder="Optional" />
          </FormField>
          <FormField
            label="YouTube source"
            error={form.formState.errors.youtubeUrl?.message}
          >
            <Input
              {...form.register("youtubeUrl")}
              placeholder="https://youtube.com/..."
            />
          </FormField>
          <FormField label="Tone" error={form.formState.errors.tone?.message}>
            <Input {...form.register("tone")} placeholder="For example: C" />
          </FormField>
          <DialogFooter className="border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit">
              <Plus data-icon="inline-start" />
              Add to picking
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function FormField({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <label>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {error && (
        <span className="mt-1 block text-xs text-destructive">{error}</span>
      )}
    </label>
  )
}
