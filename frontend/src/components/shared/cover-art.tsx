import type { ReactNode } from "react"

import type { Cover, Motif } from "@/contracts/api"
import { cn } from "@/lib/utils"

const INK = "var(--ink)"
const ON = "var(--on-ink)"
const POP = "var(--pop)"

/**
 * Flat drawings on a 100 × 100 plate, after hand-drawn Vietnamese song-sheet covers. Inks come from data-ink.
 * Horizons and strings run on past the plate, because the box they are shown in can be wider or taller.
 */
const MOTIFS: Record<Motif, ReactNode> = {
  moon: (
    <>
      <circle cx="58" cy="40" r="25" fill={POP} />
      <rect x="-50" y="66" width="200" height="34" fill={ON} />
      <rect x="44" y="71" width="30" height="3.4" fill={POP} rx="1.7" />
      <rect x="36" y="78" width="38" height="3.4" fill={POP} rx="1.7" />
      <rect x="50" y="85" width="26" height="3.4" fill={POP} rx="1.7" />
      <rect x="42" y="92" width="20" height="3.4" fill={POP} rx="1.7" />
      <path d="M0 66c8-9 15-11 22-6 5-7 12-4 14 6z" fill={ON} />
    </>
  ),
  waves: (
    <>
      <circle cx="50" cy="46" r="24" fill={POP} />
      <path
        d="M-75 50q12.5-12 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0"
        fill="none"
        stroke={ON}
        strokeWidth="6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-75 63q12.5-12 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0"
        fill="none"
        stroke={ON}
        strokeWidth="6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-75 76q12.5-12 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0"
        fill="none"
        stroke={ON}
        strokeWidth="6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-75 89q12.5-12 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0"
        fill="none"
        stroke={ON}
        strokeWidth="6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-75 102q12.5-12 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0"
        fill="none"
        stroke={ON}
        strokeWidth="6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
    </>
  ),
  rays: (
    <>
      <path d="M50 104L500.0 104.0L494.6 33.5Z" fill={ON} />
      <path d="M50 104L478.1 -35.2L451.1 -100.3Z" fill={ON} />
      <path d="M50 104L414.2 -160.6L368.3 -214.3Z" fill={ON} />
      <path d="M50 104L314.6 -260.2L254.3 -297.1Z" fill={ON} />
      <path d="M50 104L189.2 -324.1L120.5 -340.6Z" fill={ON} />
      <path d="M50 104L50.0 -346.0L-20.5 -340.6Z" fill={ON} />
      <path d="M50 104L-89.2 -324.1L-154.3 -297.1Z" fill={ON} />
      <path d="M50 104L-214.6 -260.2L-268.3 -214.3Z" fill={ON} />
      <path d="M50 104L-314.2 -160.6L-351.1 -100.3Z" fill={ON} />
      <path d="M50 104L-378.1 -35.2L-394.6 33.5Z" fill={ON} />
      <circle cx="50" cy="50" r="25" fill={INK} />
      <rect x="38" y="24" width="24" height="40" fill={POP} rx="12" />
      <path
        d="M38 34h24"
        fill="none"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M38 41h24"
        fill="none"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M38 48h24"
        fill="none"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M31 48v5a19 19 0 0 0 38 0v-5"
        fill="none"
        stroke={POP}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M50 72v30"
        fill="none"
        stroke={POP}
        strokeWidth="5"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
    </>
  ),
  rain: (
    <>
      <path
        d="M18 6l-7 17"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M40 2l-7 17"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M62 8l-7 17"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M84 2l-7 17"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M98 18l-7 17"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 34l-7 17"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M94 48l-7 17"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 64l-7 17"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M90 76l-7 17"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 56a36 34 0 0 1 72 0c-6-6-12-6-18 0-6-6-12-6-18 0-6-6-12-6-18 0-6-6-12-6-18 0z"
        fill={POP}
      />
      <path
        d="M50 20v-5M50 54v30a7 7 0 0 0 14 0"
        fill="none"
        stroke={ON}
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  record: (
    <>
      <circle cx="50" cy="54" r="41" fill={ON} />
      <circle
        cx="50"
        cy="54"
        r="34"
        fill="none"
        stroke={INK}
        strokeWidth="1.6"
      />
      <circle
        cx="50"
        cy="54"
        r="28"
        fill="none"
        stroke={INK}
        strokeWidth="1.6"
      />
      <circle
        cx="50"
        cy="54"
        r="22"
        fill="none"
        stroke={INK}
        strokeWidth="1.6"
      />
      <circle cx="50" cy="54" r="15" fill={POP} />
      <circle cx="50" cy="54" r="3.4" fill={INK} />
      <path
        d="M92 8v26L73 60"
        fill="none"
        stroke={POP}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="92" cy="9" r="6" fill={POP} />
    </>
  ),
  strings: (
    <>
      <circle cx="50" cy="56" r="38" fill={ON} />
      <circle
        cx="50"
        cy="56"
        r="31"
        fill="none"
        stroke={POP}
        strokeWidth="3.4"
      />
      <circle cx="50" cy="56" r="25" fill={INK} />
      <path
        d="M27.5-150v256"
        fill="none"
        stroke={ON}
        strokeWidth="2.2"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M36.5-150v256"
        fill="none"
        stroke={POP}
        strokeWidth="2.2"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M45.5-150v256"
        fill="none"
        stroke={ON}
        strokeWidth="2.2"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M54.5-150v256"
        fill="none"
        stroke={POP}
        strokeWidth="3"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M63.5-150v256"
        fill="none"
        stroke={ON}
        strokeWidth="3"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M72.5-150v256"
        fill="none"
        stroke={POP}
        strokeWidth="3"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
    </>
  ),
  birds: (
    <>
      <path
        d="M-112 30q54-9 108 0t108 0 108 0"
        fill="none"
        stroke={ON}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-112 43q54-9 108 0t108 0 108 0"
        fill="none"
        stroke={ON}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-112 56q54-9 108 0t108 0 108 0"
        fill="none"
        stroke={ON}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-112 69q54-9 108 0t108 0 108 0"
        fill="none"
        stroke={ON}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-112 82q54-9 108 0t108 0 108 0"
        fill="none"
        stroke={ON}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <g transform="translate(24 28) scale(1 1)">
        <path
          d="M-11 1c0-8 6-12 12-11 1-4 4-6 8-5l5 3-5 2c1 9-5 14-12 14l-8 6 1-7z"
          fill={POP}
        />
      </g>
      <g transform="translate(52 55) scale(-1 1)">
        <path
          d="M-11 1c0-8 6-12 12-11 1-4 4-6 8-5l5 3-5 2c1 9-5 14-12 14l-8 6 1-7z"
          fill={ON}
        />
      </g>
      <g transform="translate(76 41) scale(-1 1)">
        <path
          d="M-11 1c0-8 6-12 12-11 1-4 4-6 8-5l5 3-5 2c1 9-5 14-12 14l-8 6 1-7z"
          fill={POP}
        />
      </g>
      <g transform="translate(38 80) scale(1 1)">
        <path
          d="M-11 1c0-8 6-12 12-11 1-4 4-6 8-5l5 3-5 2c1 9-5 14-12 14l-8 6 1-7z"
          fill={POP}
        />
      </g>
      <g transform="translate(82 79) scale(1 1)">
        <path
          d="M-11 1c0-8 6-12 12-11 1-4 4-6 8-5l5 3-5 2c1 9-5 14-12 14l-8 6 1-7z"
          fill={ON}
        />
      </g>
    </>
  ),
  hills: (
    <>
      <circle cx="68" cy="32" r="17" fill={POP} />
      <path
        d="M-60 95C-40 95-13.5 89-5 74C12 44 30 40 46 60S78 52 105 58C118 61 140 70 160 70V105H-60z"
        fill={ON}
      />
      <path
        d="M-60 100C-40 100-17 104.5-5 92C20 66 44 74 60 84S88 72 105 74C118 75.5 140 84 160 84V105H-60z"
        fill={POP}
      />
      <path
        d="M-60 107C-40 107-17 111.5-5 99C20 73 44 81 60 91S88 79 105 81C118 82.5 140 91 160 91"
        fill="none"
        stroke={ON}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-60 115C-40 115-17 119.5-5 107C20 81 44 89 60 99S88 87 105 89C118 90.5 140 99 160 99"
        fill="none"
        stroke={ON}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M-60 123C-40 123-17 127.5-5 115C20 89 44 97 60 107S88 95 105 97C118 98.5 140 107 160 107"
        fill="none"
        stroke={ON}
        strokeWidth="2.6"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
    </>
  ),
  lotus: (
    <>
      <path d="M50 16c14 16 17 36 0 56-17-20-14-40 0-56z" fill={POP} />
      <path
        d="M22 28c18 6 28 22 26 46C28 72 18 52 22 28zM78 28c-18 6-28 22-26 46C72 72 82 52 78 28z"
        fill={ON}
      />
      <path
        d="M3 50c18-3 34 6 43 26C24 80 8 70 3 50zM97 50c-18-3-34 6-43 26 22 4 38-6 43-26z"
        fill={POP}
      />
      <path
        d="M8 84h30M44 84h48M20 92h44M72 92h14"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  window: (
    <>
      <rect x="27" y="18" width="46" height="70" fill={POP} />
      <rect x="5" y="18" width="19" height="70" fill={ON} />
      <rect x="8.5" y="24" width="12" height="3.2" fill={INK} />
      <rect x="8.5" y="32" width="12" height="3.2" fill={INK} />
      <rect x="8.5" y="40" width="12" height="3.2" fill={INK} />
      <rect x="8.5" y="48" width="12" height="3.2" fill={INK} />
      <rect x="8.5" y="56" width="12" height="3.2" fill={INK} />
      <rect x="8.5" y="64" width="12" height="3.2" fill={INK} />
      <rect x="8.5" y="72" width="12" height="3.2" fill={INK} />
      <rect x="8.5" y="80" width="12" height="3.2" fill={INK} />
      <rect x="76" y="18" width="19" height="70" fill={ON} />
      <rect x="79.5" y="24" width="12" height="3.2" fill={INK} />
      <rect x="79.5" y="32" width="12" height="3.2" fill={INK} />
      <rect x="79.5" y="40" width="12" height="3.2" fill={INK} />
      <rect x="79.5" y="48" width="12" height="3.2" fill={INK} />
      <rect x="79.5" y="56" width="12" height="3.2" fill={INK} />
      <rect x="79.5" y="64" width="12" height="3.2" fill={INK} />
      <rect x="79.5" y="72" width="12" height="3.2" fill={INK} />
      <rect x="79.5" y="80" width="12" height="3.2" fill={INK} />
      <path
        d="M50 18v70M27 46h46"
        fill="none"
        stroke={INK}
        strokeWidth="3"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path d="M34 88c-1-9 3-13 9-13s10 4 9 13z" fill={ON} />
      <path
        d="M43 76c-1-9-7-13-12-14M43 76c0-12 3-18 9-23M43 76c3-7 8-9 13-9"
        fill="none"
        stroke={ON}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="-50" y="88" width="200" height="5" fill={ON} />
    </>
  ),
  boat: (
    <>
      <circle cx="28" cy="30" r="15" fill={POP} />
      <path d="M8 66c22 9 58 10 86-4-7 17-22 23-44 23S15 80 8 66z" fill={ON} />
      <path d="M42 40l17-14 17 14z" fill={POP} />
      <path d="M50 42h18l5 24H45z" fill={ON} />
      <path
        d="M80 34L62 92"
        fill="none"
        stroke={POP}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M-76 92q9-6 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0"
        fill="none"
        stroke={ON}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  lamp: (
    <>
      <path d="M58 30L22 100h78L74 30z" fill={POP} />
      <path
        d="M66 26V12c0-10-26-12-34 0V104"
        fill="none"
        stroke={ON}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M52 30c0-9 28-9 28 0z" fill={ON} />
      <path d="M66 104c-2-14-1-24 5-24s7 10 5 24z" fill={ON} />
      <circle cx="71" cy="74" r="5" fill={ON} />
      <circle cx="14" cy="16" r="1.8" fill={ON} />
      <circle cx="20" cy="44" r="1.8" fill={ON} />
      <circle cx="90" cy="18" r="1.8" fill={ON} />
      <circle cx="12" cy="72" r="1.8" fill={ON} />
    </>
  ),
}

/**
 * The drawing alone, anchored to the bottom so a taller box gets more plain ink above it (room for a title).
 * Decorative: the title always stands next to it or on it.
 */
export function CoverArt({
  cover,
  className,
}: {
  cover: Cover
  className?: string
}) {
  return (
    <svg
      data-ink={cover.ink}
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      className={cn("block bg-ink", className)}
    >
      {MOTIFS[cover.motif]}
    </svg>
  )
}
