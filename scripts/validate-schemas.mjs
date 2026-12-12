// Validates every shipped data file against its JSON Schema with ajv, independently of the
// mod's own small validator. Files whose name starts with "invalid-" must fail.
// Run: node scripts/validate-schemas.mjs

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import Ajv from 'ajv/dist/2020.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = path => readFileSync(join(root, path), 'utf8')
const ajv = new Ajv({ allErrors: true, strict: true })
const schema = name => ajv.compile(JSON.parse(read(`schema/${name}`)))
const rules = schema('rules.schema.json')
const plus = schema('plus.schema.json')
const state = schema('state.schema.json')

const jobs = [
  ...readdirSync(join(root, 'rules')).filter(n => n.endsWith('.json')).map(n => [`rules/${n}`, n.startsWith('plus-') ? plus : rules]),
  ...readdirSync(join(root, 'fixtures')).filter(n => n.endsWith('.json')).map(n => [`fixtures/${n}`, state]),
]

let failed = 0
for (const [path, validate] of jobs) {
  const mustFail = /(^|\/)invalid-/.test(path)
  let ok
  try {
    ok = validate(JSON.parse(read(path)))
  } catch {
    ok = false
  }
  if (ok === mustFail) {
    failed++
    console.error(`✗ ${path} ${mustFail ? 'passed but must fail' : ajv.errorsText(validate.errors)}`)
  } else console.log(`✓ ${path}${mustFail ? ' (fails, as it should)' : ''}`)
}
if (failed > 0) process.exit(1)
