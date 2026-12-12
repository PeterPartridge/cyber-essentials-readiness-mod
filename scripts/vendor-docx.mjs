// Bundles the pinned docx package (and its dependencies, fflate and nanoid)
// into vendor/docx.mjs, the one file the mod imports: a mod cannot load npm
// packages at run time. Run after changing the docx version in package.json,
// then run the tests. The licences go beside it.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { build } from 'esbuild'

const ROOT = join(import.meta.dirname, '..')
const pkg = name => JSON.parse(readFileSync(join(ROOT, 'node_modules', name, 'package.json'), 'utf8'))
const version = pkg('docx').version

const result = await build({
  stdin: { contents: "export * from 'docx'", resolveDir: ROOT, sourcefile: 'docx-entry.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  minify: true,
  legalComments: 'none',
  write: false,
})
const code = result.outputFiles[0].text
if (/\bimport\(/.test(code)) throw new Error('the bundle holds import(), which a mod cannot load')
writeFileSync(
  join(ROOT, 'vendor/docx.mjs'),
  `// docx ${version} (MIT) with fflate ${pkg('fflate').version} and nanoid ${pkg('nanoid').version} (MIT), bundled by scripts/vendor-docx.mjs. Do not edit.\n${code}`,
)
const licences = ['docx', 'fflate', 'nanoid']
  .map(name => `${name} ${pkg(name).version}\n${'='.repeat(40)}\n${readFileSync(join(ROOT, 'node_modules', name, 'LICENSE'), 'utf8').trim()}\n`)
  .join('\n')
writeFileSync(join(ROOT, 'vendor/THIRD-PARTY-LICENSES.txt'), licences)
console.log(`vendor/docx.mjs: docx ${version}, ${code.length} bytes`)
