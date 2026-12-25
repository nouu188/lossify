import { config } from "zod/v4/core"

// By default zod turns schemas into code with new Function, which the page's security policy forbids. It reads this
// when a schema is made, so main.tsx imports it before any page.
config({ jitless: true })
