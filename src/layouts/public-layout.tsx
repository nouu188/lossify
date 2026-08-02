import { Link, Outlet } from "react-router-dom"

import { LossifyLogo } from "@/components/shared/lossflow-logo"
import { ThemeToggle } from "@/components/shared/theme-toggle"
import { Button } from "@/components/ui/button"

export function PublicLayout() {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="Lossify home">
            <LossifyLogo />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="outline" render={<Link to="/login" />}>
              Enter workspace
            </Button>
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
