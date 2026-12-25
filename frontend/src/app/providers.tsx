import type { ReactNode } from "react"
import { Provider } from "react-redux"

import { store } from "@/app/store"
import { WaitingChange } from "@/components/states/waiting-change"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SignOutQuestion } from "@/features/backstage/sign-out-question"
import { KeepLanguage } from "@/features/language/keep-language"
import { toasterCode } from "@/lib/toasts"

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <KeepLanguage />
      <ThemeProvider storageKey="Lossify.theme">
        {/* A short delay keeps tooltips from flashing while the pointer crosses
            a toolbar on its way somewhere else. */}
        <TooltipProvider delay={350}>{children}</TooltipProvider>
        <SignOutQuestion />
        <WaitingChange />
        {/* One at a time: a stack would cover the row or field it talks about. */}
        <toasterCode.Part limit={1} />
      </ThemeProvider>
    </Provider>
  )
}
