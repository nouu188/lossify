import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** Text fonts lack true accidentals, so they are drawn. */
function Accidental({ kind }: { kind: "sharp" | "flat" }) {
  return (
    <svg
      viewBox="0 0 10 20"
      className="mx-[0.02em] inline-block h-[0.82em] w-[0.41em] -translate-y-[0.22em]"
      fill="none"
      stroke="currentColor"
    >
      {kind === "sharp" ? (
        <>
          <path d="M3.4 3.5v15M6.8 1.5v15" strokeWidth="1.3" />
          <path d="M1 9l8.2-2.4M1 14l8.2-2.4" strokeWidth="2.5" />
        </>
      ) : (
        <path
          d="M2.2 1v16.5c4.2-2.4 6-4.6 6-6.8 0-2.6-3.3-2.9-6-.4"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}

/** A musical key: B♭m, F♯. Free text that is not a key ("Capo 2") is shown as written. */
export function KeyName({
  value,
  className,
}: {
  value: string
  className?: string
}) {
  const t = useTexts()
  const match = /^([A-Ga-g])([#♯b♭]?)(.*)$/.exec(value.trim())
  if (!match || match[3].length > 4)
    return <span className={cn("font-semibold", className)}>{value}</span>
  const [, letter, accidental, rest] = match
  const note = letter.toUpperCase()
  const sign = accidental ? (/[#♯]/.test(accidental) ? "sharp" : "flat") : null
  const minor = /^m(in(or)?)?$/.test(rest)
  return (
    <span className={cn("font-semibold whitespace-nowrap", className)}>
      <span aria-hidden="true">
        {note}
        {sign && <Accidental kind={sign} />}
        {rest}
      </span>
      <span className="sr-only">
        {t.music.spokenKey({ note, sign, minor, rest: minor ? "" : rest })}
      </span>
    </span>
  )
}
