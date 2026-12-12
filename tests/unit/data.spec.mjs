import assert from 'node:assert/strict'
import { test } from 'node:test'

import { render } from '../../scripts/gen-test-data.mjs'
import { readText } from './helpers.mjs'

test('tests/data.gen.ts matches the rules, schemas and fixtures (run: node scripts/gen-test-data.mjs)', () => {
  assert.equal(readText('tests/data.gen.ts'), render())
})
