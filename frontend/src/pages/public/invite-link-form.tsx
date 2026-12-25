import { useState } from "react"
import { useNavigate } from "react-router-dom"

import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { inviteCodeFrom } from "@/pages/public/invite-code"
import { useTexts } from "@/texts"

/** For somebody who has the link in a chat on this phone, where tapping it opens another browser. */
export function InviteLinkForm() {
  const { common, invitations } = useTexts()
  const t = invitations.noClub
  const navigate = useNavigate()
  const [text, setText] = useState("")
  const [isWrong, setIsWrong] = useState(false)

  return (
    <form
      noValidate
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        const code = inviteCodeFrom(text)
        if (code) return navigate(`/join/${code}`)
        setIsWrong(true)
        event.currentTarget.querySelector("input")?.focus()
      }}
    >
      <Label htmlFor="invite-link">{t.linkLabel}</Label>
      <div className="flex gap-2">
        <Input
          id="invite-link"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="go"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setIsWrong(false)
          }}
          aria-invalid={isWrong || undefined}
          aria-describedby={isWrong ? "invite-link-error" : undefined}
        />
        <Button type="submit" variant="outline" className="pointer-coarse:h-11">
          {common.open}
        </Button>
      </div>
      <FieldError
        id="invite-link-error"
        className="text-sm"
        message={
          isWrong ? t.linkWrong({ host: window.location.host }) : undefined
        }
      />
    </form>
  )
}
