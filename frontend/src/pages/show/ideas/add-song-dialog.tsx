import { zodResolver } from "@hookform/resolvers/zod"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { ArrowLeft, X } from "lucide-react"
import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { useNavigate } from "react-router-dom"

import { useGetSpaceQuery } from "@/app/api/endpoints/spaces"
import { useOpener } from "@/components/shared/use-opener"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Drawer, DrawerContent } from "@/components/ui/drawer"
import {
  createSongSchema,
  type CreateSongInput,
  type LineupSection,
} from "@/contracts/api"
import { readDraft, useDraft } from "@/hooks/use-draft"
import { useIsMobile } from "@/hooks/use-mobile"
import {
  SongDetails,
  type AddedSong,
  type SongForm,
} from "@/pages/show/ideas/add-song-details"
import { FindSong } from "@/pages/show/ideas/add-song-find"
import {
  EMPTY_SONG,
  findLink,
  type SongOption,
} from "@/pages/show/ideas/song-options"
import { useTexts } from "@/texts"

interface AddSongProps {
  spaceId: string
  /** Show admins: the lineup sections the song can go straight into. Leave out for everyone else. */
  sections?: LineupSection[]
  /** Where the song goes unless someone changes it. Left out: the first section. null: Ideas. */
  defaultSectionId?: string | null
}

/** Find a song by name or link, check the details, add it. What was typed survives closing the dialog. */
export function AddSongDialog({
  open,
  onOpenChange,
  ...props
}: AddSongProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const isMobile = useIsMobile()
  // Dialogs render outside the show's frame, so they bring the show's ink themselves.
  const ink = useGetSpaceQuery(props.spaceId).data?.cover.ink
  const finalFocus = useOpener(open)
  const panel = <AddSongPanel {...props} onClose={() => onOpenChange(false)} />

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerPrimitive.VirtualKeyboardProvider>
          <DrawerContent
            data-ink={ink}
            finalFocus={finalFocus}
            className="h-[94dvh] max-h-[94dvh]"
          >
            {panel}
          </DrawerContent>
        </DrawerPrimitive.VirtualKeyboardProvider>
      </Drawer>
    )
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Hangs from the top, so the field stays put while results come in below it. */}
      <DialogContent
        data-ink={ink}
        finalFocus={finalFocus}
        showCloseButton={false}
        className="top-[10dvh] flex max-h-[80dvh] max-w-xl translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:p-0"
      >
        {panel}
      </DialogContent>
    </Dialog>
  )
}

interface Draft {
  query: string
  step: "find" | "details"
  song: SongForm
}

function AddSongPanel({
  spaceId,
  sections = [],
  defaultSectionId,
  onClose,
}: AddSongProps & { onClose: () => void }) {
  const t = useTexts("show")
  const navigate = useNavigate()
  const draftKey = `add-song:${spaceId}`
  const [saved] = useState(() => readDraft<Draft>(draftKey))
  const [query, setQuery] = useState(saved?.query ?? "")
  const [step, setStep] = useState<Draft["step"]>(saved?.step ?? "find")
  const [added, setAdded] = useState<AddedSong | null>(null)

  const home =
    defaultSectionId === null ? undefined : defaultSectionId || sections[0]?.id
  const form = useForm<SongForm, unknown, CreateSongInput>({
    resolver: zodResolver(createSongSchema),
    defaultValues: { ...EMPTY_SONG, ...saved?.song, sectionId: home },
    mode: "onTouched",
  })
  const song = useWatch({ control: form.control }) as SongForm
  const draft = useDraft<Draft>(draftKey, { query, step, song }, true)

  const choose = (option: Pick<SongOption, "song" | "existingId">) => {
    if (option.existingId) {
      draft.clear()
      onClose()
      navigate(`/app/shows/${spaceId}/songs/${option.existingId}`)
      return
    }
    const { notes, sectionId } = form.getValues()
    form.reset({ ...EMPTY_SONG, notes, sectionId, ...option.song })
    setStep("details")
  }

  const searchAgain = () => {
    // The link is in the form by now; searching for another song starts from an empty field.
    if (findLink(query)) setQuery("")
    setAdded(null)
    setStep("find")
  }

  const finish = (song: AddedSong, another: boolean) => {
    if (!another) {
      draft.clear()
      onClose()
      return
    }
    form.reset({ ...EMPTY_SONG, sectionId: form.getValues("sectionId") })
    setQuery("")
    setAdded(song)
    setStep("find")
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 px-5 pt-4 pb-3 md:px-6 md:pt-5">
        {step === "details" && (
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2.5"
            aria-label={t.ideas.search.back}
            onClick={searchAgain}
          >
            <ArrowLeft aria-hidden="true" />
          </Button>
        )}
        <DialogTitle className="flex-1">
          {home === undefined ? t.ideas.add : t.common.addSong}
        </DialogTitle>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2.5"
          aria-label={t.common.close}
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      {step === "find" ? (
        <FindSong
          spaceId={spaceId}
          query={query}
          onQueryChange={setQuery}
          added={added}
          onChoose={choose}
        />
      ) : (
        <SongDetails
          spaceId={spaceId}
          sections={sections}
          form={form}
          onAdded={finish}
          onLeave={onClose}
        />
      )}
    </>
  )
}
