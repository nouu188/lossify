import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { promisify } from "node:util"
import { brotliCompress } from "node:zlib"
import type { Plugin } from "vite"

const compress = promisify(brotliCompress)

/**
 * Writes "name.js.br" beside every script and stylesheet, as small as it gets. That takes too long to do for each
 * request, so a proxy that packs while it sends puts in less effort, and a page is a seventh larger.
 * backend/src/page.ts sends these files. Where somebody else serves the page they do no harm.
 */
export function compressed(): Plugin {
  return {
    name: "lossify-compressed",
    apply: "build",
    // From the disk: other plugins still change the files until they are written.
    async writeBundle({ dir }, bundle) {
      const files = Object.keys(bundle).filter((name) =>
        /\.(js|css)$/.test(name)
      )
      await Promise.all(
        files.map(async (name) => {
          const file = join(dir!, name)
          await writeFile(`${file}.br`, await compress(await readFile(file)))
        })
      )
    },
  }
}
