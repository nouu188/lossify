import { MoreHorizontal } from "lucide-react"
import { useId, useRef, useState } from "react"

import {
  useRenewAskLinkMutation,
  useTurnOffAskLinkMutation,
  useTurnOnAskLinkMutation,
} from "@/app/api/endpoints/join-requests"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { AskLinkDto } from "@/contracts/api"
import { readDraft, useDraft } from "@/hooks/use-draft"
import { chatLinks } from "@/lib/chat-links"
import { copyWhenReady } from "@/lib/clipboard"
import { notify } from "@/lib/notify"
import { copyValue } from "@/lib/send-message"
import { textsNow, useTexts } from "@/texts"

const MENU_ITEM = "pointer-coarse:min-h-11"

/**
 * A text for a public post, to paste wherever the club has its people. The link in it only lets them ask, and stands in a
 * line of its own that nobody can break while editing. It goes on with the first copy, not when somebody has a look.
 */
export function PostSheet({
  wid,
  clubName,
  ask,
  open,
  onOpenChange,
  fallbackFocus,
}: {
  wid: string
  clubName: string
  /** null: there has never been one. */
  ask: AskLinkDto | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Where the keyboard goes on when the button that opened this is gone. */
  fallbackFocus: () => HTMLElement | null
}) {
  const { common, copied, people } = useTexts("club")
  const t = people.post
  const textId = useId()
  const draftKey = `post.${wid}`
  /** null: as Lossify wrote it. */
  const [own, setOwn] = useState<string | null>(() => readDraft(draftKey))
  useDraft(draftKey, own, own !== null)
  const text = own ?? copied.recruit.text({ club: clubName })
  const link = ask?.open ? chatLinks.join(ask.code) : null

  const [turnOn, { isLoading: turningOn }] = useTurnOnAskLinkMutation()
  const [renew, { isLoading: renewing }] = useRenewAskLinkMutation()
  const [turnOff, { isLoading: turningOff }] = useTurnOffAskLinkMutation()
  const [confirming, setConfirming] = useState<"renew" | "off" | null>(null)
  const copyButton = useRef<HTMLButtonElement>(null)
  /** The menu goes with the link, but only once the club is loaded again. */
  const menuGoes = useRef(false)

  const copy = async () => {
    const working = ask?.open ? Promise.resolve(ask) : turnOn(wid).unwrap()
    const post = working.then(({ code }) =>
      [text.trim(), copied.recruit.link({ link: chatLinks.join(code) })]
        .filter(Boolean)
        .join("\n")
    )
    try {
      if (await copyWhenReady(post)) notify.success(t.copied)
      else
        notify.error(textsNow().shared.cannotCopy, {
          retry: () => void copy(),
        })
    } catch (error) {
      notify.failed(error, t.failed, { retry: () => void copy() })
    }
  }

  const change = async (what: "renew" | "off") => {
    const words = what === "renew" ? t.link.renew : t.link.turnOff
    try {
      await (what === "renew" ? renew(wid) : turnOff(wid)).unwrap()
      menuGoes.current = what === "off"
      setConfirming(null)
      notify.success(words.done)
    } catch (error) {
      notify.failed(error, words.failed, { retry: () => void change(what) })
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.open}
      description={t.lead}
      fallbackFocus={fallbackFocus}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {common.close}
          </Button>
          <PendingButton
            ref={copyButton}
            pending={turningOn}
            pendingLabel={t.copy}
            onClick={() => void copy()}
          >
            {t.copy}
          </PendingButton>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <Label htmlFor={textId}>{t.text}</Label>
        <Textarea
          id={textId}
          value={text}
          className="min-h-24"
          onChange={(event) => setOwn(event.target.value)}
        />
        {link ? (
          <div className="flex min-h-11 items-center gap-2 ps-3">
            {/* Cut off at the end only for the eye: selecting it takes all of it. */}
            <p className="min-w-0 flex-1 truncate select-all md:text-sm">
              {copied.recruit.link({ link })}
            </p>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t.link.more}
                  />
                }
              >
                <MoreHorizontal aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() => void copyValue(link)}
                >
                  {t.link.copy}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() =>
                    void copyValue(copied.result({ club: clubName, link }))
                  }
                >
                  {people.requests.copyResult}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() => setConfirming("renew")}
                >
                  {t.link.renew.button}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={MENU_ITEM}
                  onClick={() => setConfirming("off")}
                >
                  {t.link.turnOff.button}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : (
          <p className="py-2 text-pretty md:text-sm">{t.off}</p>
        )}
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          {t.comments}
        </p>
      </div>

      <ConfirmDialog
        open={confirming === "renew"}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={t.link.renew.question}
        description={t.link.renew.text}
        confirmLabel={t.link.renew.button}
        cancelLabel={t.link.renew.keep}
        pending={renewing}
        onConfirm={() => void change("renew")}
      />
      <ConfirmDialog
        open={confirming === "off"}
        onOpenChange={(open) => {
          if (open) return
          menuGoes.current = false
          setConfirming(null)
        }}
        title={t.link.turnOff.question}
        description={t.link.turnOff.text}
        confirmLabel={t.link.turnOff.button}
        cancelLabel={t.link.turnOff.keep}
        pending={turningOff}
        finalFocus={() => (menuGoes.current ? copyButton.current : null)}
        onConfirm={() => void change("off")}
      />
    </ResponsiveDialog>
  )
}
