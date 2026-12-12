import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { checkRules, compareVersions, newestRulesFile } from '../../src/rules.ts'
import { unsupportedKeywords } from '../../src/validate.ts'
import { clone, list, readJson } from './helpers.mjs'

const schema = readJson('schema/rules.schema.json')
const files = list('rules').filter(name => name.endsWith('.json'))
const current = readJson('rules/v3.3.json')

describe('every rules file', () => {
  test('there is at least one', () => assert.ok(files.length > 0))
  for (const file of files) {
    test(`${file} is sound`, () => assert.deepEqual(checkRules(readJson(`rules/${file}`), schema, file), []))
  }
})

describe('checkRules catches', () => {
  test('a duplicate check id', () => {
    const rules = clone(current)
    rules.controls[1].checks[0].id = rules.controls[0].checks[0].id
    assert.match(checkRules(rules, schema).join('\n'), /used more than once/)
  })
  test('four controls', () => {
    const rules = clone(current)
    rules.controls.pop()
    assert.match(checkRules(rules, schema).join('\n'), /at least 5/)
  })
  test('a duplicated control', () => {
    const rules = clone(current)
    rules.controls[4].id = rules.controls[0].id
    assert.match(checkRules(rules, schema).join('\n'), /more than once/)
  })
  test('an auto-fail rule with no check', () => {
    const rules = clone(current)
    for (const control of rules.controls) {
      control.checks = control.checks.filter((check) => check.autoFailRule !== 'patch-14-days')
    }
    assert.match(checkRules(rules, schema).join('\n'), /"patch-14-days" has no check/)
  })
  test('an auto-fail check naming no rule', () => {
    const rules = clone(current)
    delete rules.controls[2].checks[0].autoFailRule
    assert.match(checkRules(rules, schema).join('\n'), /names no autoFailRule/)
  })
  test('a version that differs from the file name', () => {
    assert.match(checkRules(current, schema, 'v3.4.json').join('\n'), /file name says 3.4/)
  })
  test('a misspelt field', () => {
    const rules = clone(current)
    rules.controls[0].checks[0].autofail = true
    assert.match(checkRules(rules, schema).join('\n'), /autofail: is not allowed/)
  })
})

test('versions compare as numbers, not text', () => {
  assert.ok(compareVersions('3.10', '3.9') > 0)
  assert.equal(newestRulesFile(['v3.3.json', 'v3.10.json', 'v3.4.json', 'README.md']), 'v3.10.json')
  assert.equal(newestRulesFile([]), undefined)
})

test('the schemas use only keywords the mod understands', () => {
  for (const name of list('schema')) assert.deepEqual(unsupportedKeywords(readJson(`schema/${name}`)), [], name)
})
