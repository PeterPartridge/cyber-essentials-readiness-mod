import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { mergeState, secretsIn } from '../../src/merge.ts'

const NOW = '2026-12-12T10:00:00.000Z'
const base = () => ({
  schema: 1,
  rulesVersion: '3.3',
  organisation: { name: 'Acme', staffCount: 10, legalEntities: [], scope: 'whole', scopeJustification: '' },
  results: [{ checkId: 'a', status: 'fail', evidence: 'old', owner: 'Sam' }],
})

describe('mergeState', () => {
  test('starts a state from nothing', () => {
    const state = mergeState(undefined, { organisation: { name: 'Acme' } }, '3.3', NOW)
    assert.deepEqual(state, { organisation: { name: 'Acme' }, schema: 1, rulesVersion: '3.3', lastCheckedAt: NOW })
  })

  test('merges organisation field by field', () => {
    const state = mergeState(base(), { organisation: { staffCount: 12 } }, '3.3', NOW)
    assert.equal(state.organisation.name, 'Acme')
    assert.equal(state.organisation.staffCount, 12)
  })

  test('merges a result by checkId and keeps fields not sent', () => {
    const state = mergeState(base(), { results: [{ checkId: 'a', status: 'pass' }] }, '3.3', NOW)
    assert.equal(state.results.length, 1)
    assert.deepEqual(state.results[0], { checkId: 'a', status: 'pass', evidence: 'old', owner: 'Sam' })
  })

  test('adds a new result, and accepts a single result not in a list', () => {
    const state = mergeState(base(), { results: { checkId: 'b', status: 'unknown' } }, '3.3', NOW)
    assert.deepEqual(state.results.map(r => r.checkId), ['a', 'b'])
  })

  test('keeps the rules version the answers were started under', () => {
    assert.equal(mergeState({ ...base(), rulesVersion: '3.2' }, {}, '3.3', NOW).rulesVersion, '3.2')
  })

  test('sets lastCheckedAt and changes neither input', () => {
    const current = base()
    const update = { results: [{ checkId: 'a', status: 'pass' }] }
    const before = JSON.stringify([current, update])
    assert.equal(mergeState(current, update, '3.3', NOW).lastCheckedAt, NOW)
    assert.equal(JSON.stringify([current, update]), before)
  })
})

describe('secretsIn', () => {
  test('finds nothing in an ordinary answer', () => assert.deepEqual(secretsIn({ results: [{ checkId: 'a', evidence: 'MFA on for 12 users' }] }), []))
  test('finds a private key', () => assert.notDeepEqual(secretsIn({ results: [{ evidence: '-----BEGIN RSA PRIVATE KEY-----' }] }), []))
  test('finds a GitHub token', () => assert.notDeepEqual(secretsIn({ answer: 'ghp_' + 'a'.repeat(36) }), []))
})
