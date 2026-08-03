import { ArrowRight, CalendarClock, ListMusic, Users2 } from "lucide-react"
import { Link } from "react-router-dom"

import { SpectrumRail } from "@/components/shared/spectrum-rail"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

/**
 * The three stages are a real sequence — a song cannot be scheduled before it
 * has performers — so they are numbered. The rail color advances along the
 * spectrum to match.
 */
const stages = [
  {
    step: "01",
    title: "Pick the songs",
    body: "Members propose songs into a shared pool. Show managers promote the ones that make the lineup.",
    icon: ListMusic,
    rail: "var(--spectrum-5)",
  },
  {
    step: "02",
    title: "Fill the roles",
    body: "Every song lists the roles it needs. Assign performers and see at a glance which seats are still open.",
    icon: Users2,
    rail: "var(--spectrum-3)",
  },
  {
    step: "03",
    title: "Book the rehearsals",
    body: "Members post the times they can play. Managers schedule sessions against real availability, not guesswork.",
    icon: CalendarClock,
    rail: "var(--brand)",
  },
]

export function LandingPage() {
  return (
    <>
      {/* Sized below full height so the first stage card is already visible,
          which is what tells a first-time visitor the page continues. */}
      <section className="flex min-h-[88svh] items-center border-b bg-muted/30 pt-16">
        <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="motion-rise max-w-3xl">
            <Badge variant="brand" className="mb-5">
              Built for Lossless Music Club
            </Badge>
            <h1 className="max-w-3xl text-4xl font-semibold tracking-normal sm:text-5xl lg:text-6xl">
              Plan every song, role, and show in one shared space.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
              Lossify gives music clubs a structured place to prepare lineups,
              review song sources, and coordinate every performer.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" render={<Link to="/login" />}>
                Enter workspace
                <ArrowRight data-icon="inline-end" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                render={<Link to="/app/spaces" />}
              >
                Preview spaces
              </Button>
            </div>
            <SpectrumRail bars={40} className="mt-14 max-w-2xl" />
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <h2 className="text-2xl font-semibold tracking-normal">
          From proposal to rehearsal
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Three stages, in the order a show actually comes together.
        </p>
        <ol className="motion-rise-group mt-10 grid gap-6 md:grid-cols-3">
          {stages.map((stage) => (
            <li
              key={stage.step}
              className="overflow-hidden rounded-lg bg-card ring-1 ring-foreground/10"
            >
              <SpectrumRail color={stage.rail} bars={20} />
              <div className="p-6">
                <div className="flex items-center gap-3">
                  <stage.icon
                    className="size-5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    {stage.step}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-semibold">{stage.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {stage.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}
