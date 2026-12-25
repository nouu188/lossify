import type { ReactNode, Ref } from "react"

/** The column beside the covers on signed-out pages: one title, one thing to do. */
export function PublicPage({
  tab,
  intro,
  title,
  titleRef,
  lead,
  children,
}: {
  /** Name in the browser tab. */
  tab: string
  /** A line that leads into the title, read as part of it. */
  intro?: string
  title: string
  /** For a page that changes in place and then sends the keyboard back to its beginning. */
  titleRef?: Ref<HTMLHeadingElement>
  /** One or two sentences under the title. */
  lead?: string
  children?: ReactNode
}) {
  return (
    <div className="grid w-full max-w-sm grid-cols-[minmax(0,1fr)] gap-6">
      <title>{`${tab} · Lossify`}</title>
      <div>
        <h1
          ref={titleRef}
          tabIndex={titleRef ? -1 : undefined}
          className="outline-none"
        >
          {intro && <span className="mb-1 block">{intro}</span>}
          <span className="block font-poster text-title break-words">
            {title}
          </span>
        </h1>
        {lead && (
          <p className="mt-2 text-pretty text-muted-foreground">{lead}</p>
        )}
      </div>
      {children}
    </div>
  )
}
