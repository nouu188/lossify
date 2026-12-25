import { cn } from "@/lib/utils"

/** A few small prints, one on the other. The newest lies on top and straight. */
export function Pile({
  pictures,
  className,
}: {
  /** The addresses of small pictures, the newest last. */
  pictures: readonly string[]
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      // As large as the cover of a song, so that the words of all rows stand in one column.
      className={cn("relative block size-13 shrink-0", className)}
    >
      {pictures.slice(-3).map((address) => (
        <span
          key={address}
          className="absolute top-0.5 left-2 block h-[calc(100%-5px)] w-[70%] rounded-cover bg-paper p-0.5 pb-1.5 outline -outline-offset-1 outline-on-paper/20 nth-last-2:translate-x-[7px] nth-last-2:translate-y-px nth-last-2:rotate-4 nth-last-3:-translate-x-[7px] nth-last-3:translate-y-px nth-last-3:-rotate-5"
        >
          <img
            alt=""
            src={address}
            decoding="async"
            draggable={false}
            // The print stays, without the browser's sign of a broken picture.
            onError={({ currentTarget }) => (currentTarget.hidden = true)}
            className="block size-full rounded-[1px] object-cover"
          />
        </span>
      ))}
    </span>
  )
}
