import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

import { compressed } from "./build/compress.ts"
import { firstScreen } from "./build/first-screen.ts"
import { online } from "./build/online.ts"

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

/** What many pages share: small, and without the libraries behind the forms. */
const isCommon = (id: string) =>
  /\/src\/(app|components|hooks|lib)\//.test(id) &&
  !/\/ui\/(checkbox|popover|radio|select|switch|toggle)/.test(id)

/**
 * Which modules go into one file. Everything else is cut by the pages that use it, and without this the frame of the app
 * alone is 40 files. Measure before changing it: a larger file for all pages costs more than it saves (ARCHITECTURE.md).
 */
const FILES = [
  // Libraries change rarely: apart from the app they stay in the browser after a release.
  { name: "vendor-react", test: /node_modules\/(react|react-dom|scheduler)\// },
  { name: "vendor-router", test: /node_modules\/react-router(-dom)?\// },
  {
    name: "vendor-state",
    test: /node_modules\/(@reduxjs|react-redux|immer|redux)\//,
  },
  { name: "vendor-icons", test: /node_modules\/lucide-react\// },
  // The frame of the app: what is needed on every page. The rest of these libraries comes with the pages that use it.
  { name: "vendor-ui", tags: ["$initial" as const], test: /node_modules/ },
  // Three little helpers. Without this line every page with a select or a list of names would load the sheets as well.
  {
    name: "vendor-ui",
    test: /@base-ui\/(react\/)?utils\/(clamp|scrollable)\.|\/shared\/steady-box\./,
  },
  { name: "shell", tags: ["$initial" as const] },
  {
    name: "overlays",
    test: /@base-ui\/react\/(dialog|drawer|toast)\/|\/src\/components\/(ui\/(dialog|drawer|toast)|shared\/responsive-dialog-full)\./,
  },
  { name: "common", test: isCommon, minShareCount: 10, maxModuleSize: 9000 },
].map((group, i, all) => ({ ...group, priority: all.length - i }))

// There the pages lie with Vercel, the server with Render and the data with Turso, and /privacy says so (src/lib/hosting.ts).
if (process.env.VERCEL) process.env.VITE_HOSTED ??= "online"

// https://vite.dev/config/
// Several dev servers (one per port) can run against one backend (see README "Multiple frontends").
// Vite keeps a "command lock" under cacheDir and refuses a second `vite` for the same project unless it has
// its own cacheDir, so every non-default port gets its own cache folder. API_TARGET points the /api proxy.
export default defineConfig({
  plugins: [react(), tailwindcss(), firstScreen(), online(), compressed()],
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
    rolldownOptions: { output: { codeSplitting: { groups: FILES } } },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts", "./src/test/setup-texts.ts"],
    css: true,
  },
})
