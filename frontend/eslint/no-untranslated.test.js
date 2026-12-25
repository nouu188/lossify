import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"
import { afterAll, describe, it } from "vitest"

import noUntranslated from "./no-untranslated.js"

Object.assign(RuleTester, { afterAll, describe, it })
const tester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
})
const error = (text) => [{ messageId: "text", data: { text } }]

tester.run("no-untranslated", noUntranslated, {
  valid: [
    `<p className="flex gap-2">{t.common.save}</p>`,
    `<Link to="/app/me" aria-current="page" />`,
    `const url = \`/app/shows/\${id}\``,
    `if (event.key === "Escape") close()`,
    `throw new Error("No connection")`,
    { code: `<p>Lossify AI</p>`, options: [{ allow: ["Lossify AI"] }] },
  ],
  invalid: [
    { code: `<p>Add a song</p>`, errors: error("Add a song") },
    { code: `<CopyButton what="reminder" />`, errors: error("reminder") },
    { code: `notify.success("Saved")`, errors: error("Saved") },
    {
      code: `const s = \`\${n} of \${m} ready\``,
      errors: error("… of … ready"),
    },
    { code: `<button aria-label="close" />`, errors: error("close") },
  ],
})
