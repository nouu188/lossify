import { useRef, useState } from "react"

import { PartsChips } from "@/components/shared/parts-chips"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** What somebody sings or plays, from the club's own parts. Every tap is saved, the last one wins. */
export function PartsPicker({
  parts,
  value,
  label,
  onSave,
  failed,
}: {
  /** The club's parts. */
  parts: string[]
  value: string[]
  label: string
  /** Refuses when it was not saved. */
  onSave: (capabilities: string[]) => Promise<unknown>
  /** "Your parts weren't saved." */
  failed: string
}) {
  const t = useTexts()
  /** Shown until the server has the same. From then on, a part can get another name while this is open. */
  const [picked, setPicked] = useState<string[] | null>(null)
  const [saving, setSaving] = useState(false)
  const next = useRef<string[] | null>(null)
  const busy = useRef(false)
  if (picked && !saving && picked.join("\n") === value.join("\n"))
    setPicked(null)

  const save = async (capabilities: string[]) => {
    setPicked(capabilities)
    next.current = capabilities
    if (busy.current) return
    busy.current = true
    setSaving(true)
    try {
      while (next.current) {
        const latest = next.current
        next.current = null
        await onSave(latest)
      }
    } catch (error) {
      next.current = null
      setPicked(null)
      notify.failed(error, failed, {
        retry: () => void save(capabilities),
      })
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  if (parts.length === 0)
    return <p className="text-muted-foreground">{t.shared.noParts}</p>

  return (
    <PartsChips
      parts={parts}
      value={picked ?? value}
      label={label}
      onChange={(chosen) => void save(chosen)}
    />
  )
}
