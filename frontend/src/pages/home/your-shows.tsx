import { Link } from "react-router-dom"

import { SheetCover } from "@/components/shared/sheet-cover"
import type { HomeShowDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useTexts } from "@/texts"

/** Covers of the shows the caller is in, soonest first. */
export function YourShows({ shows }: { shows: HomeShowDto[] }) {
  const t = useTexts()
  const format = useFormat()
  return (
    <section>
      <h2 className="mb-3 font-poster text-section">{t.home.shows}</h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))] gap-3 sm:grid-cols-3 lg:grid-cols-2">
        {shows.map(({ space }) => (
          <li key={space.id}>
            <Link
              to={`/app/shows/${space.id}`}
              className="block rounded-cover transition-transform duration-(--duration-base) ease-(--ease-out) hover:-translate-y-1"
            >
              <SheetCover
                cover={space.cover}
                title={space.name}
                meta={format.day(space.eventAt)}
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
