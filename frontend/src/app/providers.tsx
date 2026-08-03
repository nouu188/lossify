import type { ReactNode } from "react"
import { Provider } from "react-redux"

import { store } from "@/app/store"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/toast"
import { TooltipProvider } from "@/components/ui/tooltip"

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <ThemeProvider storageKey="Lossify.theme">
        {/* A short delay keeps tooltips from flashing while the pointer crosses
            a toolbar on its way somewhere else. */}
        <TooltipProvider delay={350}>{children}</TooltipProvider>
        <Toaster />
      </ThemeProvider>
    </Provider>
  )
}
