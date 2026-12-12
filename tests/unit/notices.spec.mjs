import assert from 'node:assert/strict'
import { test } from 'node:test'

import { autoFailsOf, autoFailToast, renewalKey, renewalThreshold, statusFor } from '../../src/notices.ts'
import { assess } from '../../src/verdict.ts'
import { readJson } from './helpers.mjs'

const rules = readJson('rules/v3.3.json')
const ok = (state, today = '2026-12-12') => ({ kind: 'ok', assessment: assess(rules, state, today) })
const sample = () => readJson('fixtures/sample-not-ready.json')
const withStatus = (checkId, status) => {
  const state = readJson('fixtures/all-pass.json')
  state.results.find(result => result.checkId === checkId).status = status
  return state
}

test('the status line is hidden with no state file and says so when the file is invalid', () => {
  assert.equal(statusFor({ kind: 'missing' }), undefined)
  assert.equal(statusFor({ kind: 'loading' }), undefined)
  assert.equal(statusFor({ kind: 'invalid', errors: ['x'] }), 'CE · readiness file invalid')
  assert.match(statusFor(ok(sample())), /^CE v3\.3 · 2 auto-fails · \d+ gaps · renews in 84 days$/)
})

test('the first look in a session sets the baseline and toasts nothing', () => {
  assert.equal(autoFailToast(null, ok(sample())), undefined)
})

test('dropping in a failing state after none fires one toast naming every new auto-fail', () => {
  const toast = autoFailToast(autoFailsOf({ kind: 'missing' }), ok(sample()))
  assert.match(toast, /Cloud MFA, Unsupported software now fail/)
})

test('PASS to FAIL toasts; staying FAIL does not; FAIL to PASS does not', () => {
  const passing = ok(readJson('fixtures/all-pass.json'))
  const failing = ok(withStatus('af-patch-14-days', 'fail'))
  assert.match(autoFailToast(autoFailsOf(passing), failing), /14-day patching now fails/)
  assert.equal(autoFailToast(autoFailsOf(failing), failing), undefined)
  assert.equal(autoFailToast(autoFailsOf(failing), passing), undefined)
  assert.equal(autoFailToast(autoFailsOf(passing), ok(withStatus('af-patch-14-days', 'unknown'))), undefined)
})

test('renewal thresholds: 60, then 30, nothing beyond 60 or after expiry', () => {
  const at = (expiresOn) => {
    const state = readJson('fixtures/all-pass.json')
    state.certificate.expiresOn = expiresOn
    return assess(rules, state, '2026-12-12')
  }
  assert.equal(renewalThreshold(at('2027-02-11')), undefined)
  assert.equal(renewalThreshold(at('2027-02-10')), 60)
  assert.equal(renewalThreshold(at('2027-01-11')), 30)
  assert.equal(renewalThreshold(at('2026-12-12')), 30)
  assert.equal(renewalThreshold(at('2026-12-11')), undefined)
  assert.notEqual(renewalKey(at('2027-01-11'), 30), renewalKey(at('2027-01-11'), 60))
})
