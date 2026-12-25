import { Button } from "@/components/ui/button"
import type { SpaceMemberDto } from "@/contracts/api"
import { writerName } from "@/lib/names"
import { usePersonSheets } from "@/pages/show/people/use-person-sheets"
import { useTexts } from "@/texts"

/** What somebody can play, who said so, and the way to fill it in for them. For people who manage the show. */
export function PersonParts({ person }: { person: SpaceMemberDto }) {
  const t = useTexts("show")
  const { chooseParts } = usePersonSheets()
  const { name, capabilities, partsBy, partsOpen } = person
  const none = capabilities.length === 0
  const words = t.people.parts
  // Their row has just said that there are none.
  if (none && !partsOpen) return null
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {!none && (
        <p className="min-w-40 flex-1">
          {words.can(capabilities)}
          <span className="block text-sm text-muted-foreground">
            {partsBy
              ? words.chosenBy({ by: writerName(t, partsBy) })
              : words.choseThese({ name })}
          </span>
        </p>
      )}
      {partsOpen && (
        <Button variant="outline" size="sm" onClick={() => chooseParts(person)}>
          {none ? words.choose : words.change}
        </Button>
      )}
    </div>
  )
}
