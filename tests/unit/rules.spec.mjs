import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { allChecks, checkPlus, checkRules, compareVersions, newestRulesFile, plusFileFor, withPlus } from '../../src/rules.ts'
import { unsupportedKeywords } from '../../src/validate.ts'
import { clone, list, readJson } from './helpers.mjs'

const schema = readJson('schema/rules.schema.json')
const files = list('rules').filter(name => name.endsWith('.json'))
const baseFiles = files.filter(name => !name.startsWith('plus-'))
const current = readJson('rules/v3.3.json')

describe('every rules file', () => {
  test('there is at least one', () => assert.ok(baseFiles.length > 0))
  for (const file of baseFiles) {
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

describe('the Cyber Essentials Plus overlay', () => {
  const plusSchema = readJson('schema/plus.schema.json')
  const plus = readJson('rules/plus-v3.3.json')
  test('every plus file is sound against its base rules', () => {
    const plusFiles = files.filter(name => name.startsWith('plus-'))
    assert.ok(plusFiles.length > 0)
    for (const name of plusFiles) {
      const base = readJson(`rules/${name.replace(/^plus-/, '')}`)
      assert.deepEqual(checkPlus(readJson(`rules/${name}`), plusSchema, base), [], name)
    }
  })
  test('it is never picked as the newest rules', () => {
    assert.equal(newestRulesFile(['v3.3.json', 'plus-v3.4.json']), 'v3.3.json')
    assert.equal(plusFileFor('3.3'), 'plus-v3.3.json')
  })
  test('a check id the base already uses is caught', () => {
    const bad = clone(plus)
    bad.controls[0].checks[0].id = 'fw-boundary-protection'
    assert.match(checkPlus(bad, plusSchema, current).join('\n'), /used more than once/)
  })
  test('a control the base does not have is caught', () => {
    const bad = clone(plus)
    bad.controls[0].id = 'firewall'
    assert.notDeepEqual(checkPlus(bad, plusSchema, current), [])
  })
  test('a check not marked plus, or marked auto-fail, is caught', () => {
    const bad = clone(plus)
    bad.controls[0].checks[0].plus = false
    bad.controls[1].checks[0].autoFail = true
    const faults = checkPlus(bad, plusSchema, current).join('\n')
    assert.match(faults, /must say "plus": true/)
    assert.match(faults, /cannot be an auto-fail/)
  })
  test('a version that does not match the base is caught', () => {
    const bad = clone(plus)
    bad.version = '3.4'
    assert.match(checkPlus(bad, plusSchema, current).join('\n'), /base rules are 3.3/)
  })
  test('withPlus adds the plus checks to the end of their controls and leaves the base alone', () => {
    const before = JSON.stringify(current)
    const merged = withPlus(current, plus)
    assert.equal(JSON.stringify(current), before)
    assert.equal(allChecks(merged).length, allChecks(current).length + allChecks(plus).length)
    const firewalls = merged.controls.find(control => control.id === 'firewalls').checks
    assert.equal(firewalls.at(-1).id, 'plus-external-scan')
  })
})

test('every file in rules/ is a rules file or a plus overlay, so none is silently ignored', () => {
  for (const name of files) assert.match(name, /^(plus-)?v\d+\.\d+\.json$/, name)
})
