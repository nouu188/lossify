import { useUpdateSpaceMemberMutation } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { PartsPicker } from "@/components/shared/parts-picker"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import type { SpaceMemberDto } from "@/contracts/api"
import { writerName } from "@/lib/names"
import { useTexts } from "@/texts"

/** Fills in what somebody can play, for people who have not done it themselves. Every tap is saved, as on Me. */
export function ChoosePartsDialog({
  spaceId,
  person: { memberId, name, capabilities, partsBy, partsOpen },
  fallbackFocus,
  onClose,
}: {
  spaceId: string
  person: SpaceMemberDto
  fallbackFocus: () => HTMLElement | null
  onClose: () => void
}) {
  const t = useTexts("show")
  const words = t.people.parts
  const { parts } = useSession()
  const [updateMember] = useUpdateSpaceMemberMutation()
  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      fallbackFocus={fallbackFocus}
      title={words.question({ name })}
      description={partsOpen ? words.howTo({ name }) : undefined}
      footer={<Button onClick={onClose}>{t.common.done}</Button>}
    >
      {partsOpen ? (
        <PartsPicker
          parts={parts}
          value={capabilities}
          label={words.label({ name })}
          failed={words.failed({ name })}
          onSave={(next) =>
            updateMember({
              sid: spaceId,
              memberId,
              body: { capabilities: next },
            }).unwrap()
          }
        />
      ) : (
        <p>
          {capabilities.length === 0
            ? t.people.row.noParts
            : partsBy
              ? words.justCorrected({
                  by: writerName(t, partsBy),
                  parts: capabilities,
                })
              : words.justChosen({ name, parts: capabilities })}
        </p>
      )}
    </ResponsiveDialog>
  )
}
