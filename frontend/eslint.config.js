import js from "@eslint/js"
import globals from "globals"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import tseslint from "typescript-eslint"
import { defineConfig, globalIgnores } from "eslint/config"

import noUntranslated from "./eslint/no-untranslated.js"

const TESTS = ["src/test/**", "**/*.test.*", "**/*.fixture.*"]

export default defineConfig([
  globalIgnores(["dist", "src/contracts"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    // The words in src/app/api/ name what is in the cache.
    ignores: ["src/texts/**", "src/app/api/**", ...TESTS],
    plugins: { texts: { rules: { "no-untranslated": noUntranslated } } },
    rules: {
      "texts/no-untranslated": [
        "error",
        {
          allow: [
            "Lossify",
            "Lossify AI",
            "YouTube",
            "SoundCloud",
            "Spotify",
            "Google",
            // The name of the browser tab.
            "… · Lossify",
            // Keys: "Db", "F#m".
            "[A-G][#b]?m?",
            // Keys of the computer, and the badge of whatever an AI says: the same words in both languages.
            "Ctrl K",
            "Esc",
            "AI",
          ],
        },
      ],
    },
  },
  {
    // One language needs the number of songs where the other does not: `(_songs) => …`
    files: ["src/texts/**"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: TESTS,
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name='textsNow']:not(:function CallExpression)",
          message:
            "It would keep the language of the first moment. Call it inside a function.",
        },
      ],
    },
  },
  {
    files: ["src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
])
