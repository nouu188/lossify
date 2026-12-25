import { CoverArt } from "@/components/shared/cover-art"
import type { Cover } from "@/contracts/api"
import { cn } from "@/lib/utils"

/* eslint-disable texts/no-untranslated -- part of the picture, in Vietnamese for everybody and hidden from a voice */
/** Listen, sing, play, rehearse, perform, have fun: what a music club does, one song sheet each. */
const SHEETS: { word: string; cover: Cover }[] = [
  { word: "Nghe", cover: { ink: "rose", motif: "record" } },
  { word: "Hát", cover: { ink: "jade", motif: "rays" } },
  { word: "Đàn", cover: { ink: "lacquer", motif: "strings" } },
  { word: "Tập", cover: { ink: "indigo", motif: "lamp" } },
  { word: "Diễn", cover: { ink: "turmeric", motif: "lotus" } },
  { word: "Vui", cover: { ink: "leaf", motif: "rain" } },
]
/* eslint-enable texts/no-untranslated */

/** An uncut press sheet of covers. Decorative; phones show the first three. */
export function CoverWall({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "grid grid-cols-3 overflow-hidden sm:grid-cols-6 lg:grid-cols-3 lg:grid-rows-2",
        className
      )}
    >
      {SHEETS.map(({ word, cover }, i) => (
        <div
          key={word}
          data-ink={cover.ink}
          className={cn(
            "@container flex min-h-0 min-w-0 flex-col overflow-hidden ink-field",
            i > 2 && "max-sm:hidden"
          )}
        >
          <p className="px-[8cqw] pt-[5cqw] font-poster text-[min(30cqw,11svh)] leading-[1.12]">
            {word}
          </p>
          <CoverArt
            cover={cover}
            className={cn(
              "plate min-h-0 w-full flex-1 bg-transparent",
              i % 2 === 1 && "plate-2"
            )}
          />
        </div>
      ))}
    </div>
  )
}
