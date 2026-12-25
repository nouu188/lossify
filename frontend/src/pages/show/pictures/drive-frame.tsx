import { driveFrame, type DriveRef } from "@/contracts/links"
import { useTexts } from "@/texts"

/**
 * Google's own view of a folder, for a server without a key and while Google does not answer it. `credentialless` is
 * known to Chromium only: with it an admin sees what everybody sees, and not a folder that is open to them alone.
 */
export function DriveFrame({
  folder,
  name,
}: {
  folder: DriveRef
  name: string
}) {
  const { pictures: t } = useTexts("pictures")
  return (
    <div className="relative">
      <a
        href="#after-frame"
        onClick={(event) => {
          event.preventDefault()
          ;(
            event.currentTarget.parentElement?.lastElementChild as HTMLElement
          ).focus()
        }}
        className="sr-only z-1 rounded-full bg-foreground text-sm font-semibold text-background focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:px-4 focus:py-2"
      >
        {t.album.skipFrame}
      </a>
      {/* Google always draws it white. Lossify never lays anything on it. */}
      <div className="@container h-[min(65svh,36rem)] overflow-hidden rounded-lg bg-white dark:border">
        {/* On a phone Google shows one picture in a row. Drawn twice as large and shrunk to half, it shows three. */}
        <iframe
          // `true`: React leaves it out for an empty string. Its types do not know it yet.
          {...{ credentialless: true }}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          loading="lazy"
          src={driveFrame(folder)}
          title={t.album.frame({ name })}
          className="h-[200%] w-[200%] origin-top-left scale-50 @min-[40.5rem]:size-full @min-[40.5rem]:scale-100"
        />
      </div>
      <span tabIndex={-1} className="outline-none" />
    </div>
  )
}
