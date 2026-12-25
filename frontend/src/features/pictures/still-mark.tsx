import { FileText, Play } from "lucide-react"

import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** Lossify shows only a picture of it. Google Drive has the rest. */
export function StillMark({
  mark,
  small = false,
}: {
  mark: "video" | "pdf"
  small?: boolean
}) {
  const { pictures: t } = useTexts("pictures")
  const Icon = mark === "video" ? Play : FileText
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-black/65 font-semibold text-white",
        small ? "gap-1 px-1.5 py-0.5 text-xs" : "gap-2 px-4 py-2 text-sm"
      )}
    >
      <Icon
        className={cn(
          small ? "size-3" : "size-5",
          mark === "video" && "fill-current"
        )}
        aria-hidden="true"
      />
      {/* In a small square with large text there is room for the sign only. */}
      <span className={cn(small && "@max-[5rem]/mark:hidden")}>
        {mark === "video" ? t.tile.video : t.tile.pdf}
      </span>
    </span>
  )
}
