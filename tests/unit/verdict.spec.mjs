import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { allChecks } from '../../src/rules.ts'
import { assess, daysBetween, statusLine, verdictText } from '../../src/verdict.ts'
import { readJson } from './helpers.mjs'

const rules = readJson('rules/v3.3.json')
const total = allChecks(rules).length
const TODAY = '2026-12-12'
const tiles = (assessment) => Object.fromEntries(assessment.autoFails.map(tile => [tile.id, tile.status]))

describe('assess', () => {
  test('no state: every check is UNKNOWN and nothing passes', () => {
    const a = assess(rules, undefined, TODAY)
    assert.deepEqual(a.counts, { pass: 0, fail: 0, unknown: total })
    assert.equal(a.isReady, false)
    assert.deepEqual(tiles(a), { 'cloud-mfa': 'unknown', 'patch-14-days': 'unknown', 'unsupported-software': 'unknown' })
  })

  test('a state with no results: every check is UNKNOWN', () => {
    const a = assess(rules, readJson('fixtures/empty.json'), TODAY)
    assert.equal(a.counts.unknown, total)
    assert.equal(a.gaps.length, total)
    assert.equal(a.organisation, 'Example Widgets Ltd')
  })

  test('all pass: ready, and the fixture covers every check of the newest rules', () => {
    const a = assess(rules, readJson('fixtures/all-pass.json'), TODAY)
    assert.deepEqual(a.counts, { pass: total, fail: 0, unknown: 0 })
    assert.equal(a.isReady, true)
    assert.equal(verdictText(a), 'Ready')
    assert.deepEqual(a.warnings, [])
    assert.equal(statusLine(a), 'CE v3.3 · ready · renews in 200 days')
  })

  test('one failing auto-fail check makes the whole verdict Not ready', () => {
    const state = readJson('fixtures/all-pass.json')
    state.results.find(result => result.checkId === 'af-cloud-mfa-admins').status = 'fail'
    const a = assess(rules, state, TODAY)
    assert.equal(a.isReady, false)
    assert.deepEqual(tiles(a), { 'cloud-mfa': 'fail', 'patch-14-days': 'pass', 'unsupported-software': 'pass' })
    assert.equal(verdictText(a), 'Not ready: 1 failing')
    assert.equal(statusLine(a), 'CE v3.3 · 1 auto-fail · 1 gap · renews in 200 days')
  })

  test('the sample: counts, tiles, gap order and the status line', () => {
    const a = assess(rules, readJson('fixtures/sample-not-ready.json'), TODAY)
    assert.deepEqual(a.counts, { pass: 4, fail: 3, unknown: total - 7 })
    assert.deepEqual(tiles(a), { 'cloud-mfa': 'fail', 'patch-14-days': 'pass', 'unsupported-software': 'fail' })
    assert.deepEqual(a.gaps.slice(0, 4).map(gap => gap.check.id), [
      'af-unsupported-software', 'af-cloud-mfa-admins', 'af-cloud-mfa-users', 'uac-separate-admin-accounts',
    ])
    assert.equal(a.renewal.daysRemaining, 84)
    assert.equal(statusLine(a), `CE v3.3 · 2 auto-fails · ${total - 4} gaps · renews in 84 days`)
    const uac = a.controls.find(control => control.id === 'user-access-control')
    assert.deepEqual(uac.counts, { pass: 0, fail: 2, unknown: 8 })
    assert.deepEqual(a.scope.devices.find(row => row.type === 'server'), { type: 'server', owner: 'company', count: 5 })
    assert.equal(a.scope.deviceTotal, 53)
    assert.equal(a.scope.cloudServices, 3)
    assert.equal(a.scope.legalEntities, 2)
  })

  test('an older rules version warns', () => {
    const a = assess(rules, readJson('fixtures/old-rules.json'), TODAY)
    assert.match(a.warnings.join('\n'), /v3\.2\. v3\.3 is now in force/)
  })

  test('a result naming no known check warns', () => {
    const state = readJson('fixtures/empty.json')
    state.results = [{ checkId: 'made-up-check', status: 'pass' }]
    assert.match(assess(rules, state, TODAY).warnings.join('\n'), /made-up-check/)
  })
})

test('days count across a year end and after expiry', () => {
  assert.equal(daysBetween('2026-12-12', '2027-03-06'), 84)
  assert.equal(daysBetween('2026-12-12', '2026-12-09'), -3)
})

test('an expired certificate says so in the status line', () => {
  const state = readJson('fixtures/all-pass.json')
  state.certificate.expiresOn = '2026-12-09'
  assert.match(statusLine(assess(rules, state, TODAY)), /certificate expired 3 days ago/)
})
