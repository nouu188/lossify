import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import "@/lib/zod-config"
import App from "./App.tsx"
import { keepAppOffline } from "@/app/offline-shell"
import { AppProviders } from "@/app/providers"
import { startTexts } from "@/texts"

const root = document.getElementById("root")!

// index.html has already asked for these texts, so this rarely waits.
void startTexts().then(
  () =>
    createRoot(root).render(
      <StrictMode>
        <AppProviders>
          <App />
        </AppProviders>
      </StrictMode>
    ),
  () => {
    // Without texts nobody knows the language: both.
    root.textContent =
      // eslint-disable-next-line texts/no-untranslated
      "Chưa mở được Lossify. Kiểm tra mạng rồi tải lại trang. / Lossify didn't load. Check your connection and reload the page."
  }
)

keepAppOffline()
