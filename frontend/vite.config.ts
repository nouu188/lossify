import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

import { firstScreen } from "./build/first-screen.ts"

/** The dev port: VITE_PORT, else `--port <n>` / `--port=<n>` on the command line, else 5173. */
function devPort(): number {
  if (process.env.VITE_PORT) return Number(process.env.VITE_PORT)
  const argv = process.argv
  const i = argv.indexOf("--port")
  const value =
    i >= 0
      ? argv[i + 1]
      : argv.find((arg) => arg.startsWith("--port="))?.slice("--port=".length)
  return value ? Number(value) : 5173
}

const port = devPort()

// https://vite.dev/config/
// Several dev servers (one per port) can run against one backend (see README "Multiple frontends").
// Vite keeps a "command lock" under cacheDir and refuses a second `vite` for the same project unless it has
// its own cacheDir, so every non-default port gets its own cache folder. API_TARGET points the /api proxy.
export default defineConfig({
  plugins: [react(), tailwindcss(), firstScreen()],
  cacheDir: port === 5173 ? undefined : `node_modules/.vite-${port}`,
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    port,
    strictPort: true,
    proxy: {
      "/api": {
        target: process.env.API_TARGET ?? "http://127.0.0.1:3000",
        changeOrigin: false,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Vendor code changes rarely: keep it out of the app chunk so it caches on its own.
        // Not Base UI: a page should load only the parts it uses.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id))
            return "vendor-react"
          if (
            /node_modules\/(react-router|react-router-dom|@remix-run)\//.test(
              id
            )
          )
            return "vendor-router"
          if (/node_modules\/(@reduxjs|react-redux|immer|redux)\//.test(id))
            return "vendor-state"
          if (/node_modules\/lucide-react\//.test(id)) return "vendor-icons"
          return undefined
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts", "./src/test/setup-texts.ts"],
    css: true,
  },
})
