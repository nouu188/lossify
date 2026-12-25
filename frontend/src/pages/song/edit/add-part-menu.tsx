import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { sameName } from "@/contracts/logic"
import { useTexts } from "@/texts"

/** "Add part": the club's parts that are not used yet. Nothing when every one is. */
export function AddPartMenu({
  clubParts,
  usedParts,
  onAdd,
  size = "sm",
}: {
  clubParts: string[]
  /** Names already on the song, or already shown as columns. */
  usedParts: string[]
  onAdd: (partName: string) => void
  size?: "sm" | "default"
}) {
  const t = useTexts("show")
  const unused = clubParts.filter(
    (name) => !usedParts.some((used) => sameName(used, name))
  )
  if (unused.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size={size}
            className="pointer-coarse:min-h-11"
          />
        }
      >
        <Plus data-icon="inline-start" aria-hidden="true" />
        {t.song.cast.addPart}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        {unused.map((name) => (
          <DropdownMenuItem key={name} onClick={() => onAdd(name)}>
            {name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
