import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import Ajv2020 from 'ajv/dist/2020.js'

import { isEvidencePath, parseState } from '../../src/state.ts'
import { validate } from '../../src/validate.ts'
import { list, readJson, readText } from './helpers.mjs'

const schema = readJson('schema/state.schema.json')

describe('parseState', () => {
  test('no file is missing, not an error', () => assert.deepEqual(parseState(undefined, schema), { kind: 'missing' }))
  test('broken JSON is invalid with a message, and does not throw', () => {
    const loaded = parseState(readText('fixtures/invalid-json.json'), schema)
    assert.equal(loaded.kind, 'invalid')
    assert.match(loaded.errors[0], /not valid JSON/)
  })
  test('a bad status and an escaping attachment are refused', () => {
    const loaded = parseState(readText('fixtures/invalid-schema.json'), schema)
    assert.equal(loaded.kind, 'invalid')
    assert.match(loaded.errors.join('\n'), /status: must be one of/)
    assert.match(loaded.errors.join('\n'), /attachments\[0\]\.path/)
  })
  test('the sample loads', () => assert.equal(parseState(readText('fixtures/sample-not-ready.json'), schema).kind, 'ok'))
})

describe('isEvidencePath', () => {
  for (const path of ['evidence/a.png', 'evidence/sub/b.csv', '.ce-readiness/evidence/a.png', '.ce-readiness/evidence/sub/a b.csv', '.ce-readiness/evidence/..a.png']) {
    test(`allows ${path}`, () => assert.equal(isEvidencePath(path), true))
  }
  for (const path of [
    '/etc/passwd', '../.ce-readiness/evidence/a', '.ce-readiness/evidence/', '.ce-readiness/evidence/../state.json',
    '.ce-readiness/evidence/a/../../x', '.ce-readiness/evidence/./a', '.ce-readiness/evidence//a',
    '.ce-readiness/evidence/a\\..\\..\\b', 'evidence/../state.json', 'evidence/', 'other/a.png', 'evidencex/a', '/evidence/a', '.ce-readiness/evidence/a\u0000.png', '.ce-readiness/evidencex/a',
  ]) {
    test(`refuses ${JSON.stringify(path)}`, () => assert.equal(isEvidencePath(path), false))
  }
})

describe('the mod validator agrees with ajv', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true })
  const compile = (path) => ajv.getSchema(readJson(path).$id) ?? ajv.compile(readJson(path))
  const checks = [
    ['schema/state.schema.json', list('fixtures').filter(name => name.endsWith('.json') && name !== 'invalid-json.json').map(name => `fixtures/${name}`)],
    ['schema/rules.schema.json', list('rules').filter(name => name.endsWith('.json')).map(name => `rules/${name}`)],
  ]
  for (const [schemaPath, files] of checks) {
    const compiled = compile(schemaPath)
    for (const file of files) {
      test(file, () => {
        const value = readJson(file)
        assert.equal(validate(readJson(schemaPath), value).length === 0, compiled(value), JSON.stringify(compiled.errors))
      })
    }
  }
  test('both refuse the invalid fixture, so the comparison can fail', () => {
    assert.equal(compile('schema/state.schema.json')(readJson('fixtures/invalid-schema.json')), false)
  })
})
