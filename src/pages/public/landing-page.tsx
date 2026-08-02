import { ArrowRight, Music2 } from "lucide-react"
import { Link } from "react-router-dom"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export function LandingPage() {
  return (
    <section className="flex min-h-svh items-center border-b bg-muted/30 pt-16">
      <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <Badge variant="outline" className="mb-5">
            <Music2 data-icon="inline-start" />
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
        </div>
      </div>
    </section>
  )
}
