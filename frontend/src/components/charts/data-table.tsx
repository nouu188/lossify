import { cn } from "@/lib/utils"

/** The numbers of a chart as a plain table. The first cell of a row names it. */
export function DataTable({
  caption,
  head,
  rows,
}: {
  caption: string
  head: string[]
  rows: (string | number)[][]
}) {
  // The names stay in view while the numbers of a wide table scroll past them.
  const align = (i: number) =>
    i === 0
      ? "sticky left-0 min-w-20 bg-background text-left"
      : "pl-1.5 text-right sm:pl-3"
  return (
    // A long club scrolls in here; so does a wide table in very large type.
    <div
      tabIndex={0}
      role="region"
      aria-label={caption}
      className="max-h-144 overflow-auto scroll-cue print:max-h-none"
    >
      {/* Lines belong to the cells: a cell that stays in place would cover those of its row. */}
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 z-10 bg-background">
          <tr>
            {head.map((name, i) => (
              <th
                key={name}
                scope="col"
                className={cn(
                  "border-b py-2 align-bottom font-semibold max-sm:text-xs",
                  align(i)
                )}
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:not(:last-child)>*]:border-b">
          {rows.map(([name, ...cells], i) => (
            <tr key={i}>
              <th
                scope="row"
                className={cn("py-2 font-normal break-words", align(0))}
              >
                {name}
              </th>
              {cells.map((cell, at) => (
                <td key={at} className={cn("py-2", align(at + 1))}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
