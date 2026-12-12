import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { byUrgency, countsText, headline, lightOf, nextStep } from '../../src/lights.ts'

const view = (id, status, extra = {}) => ({ check: { id, text: `Check ${id}`, autoFail: false }, status, ...extra })
const assessment = (over = {}) => ({
  isReady: false,
  counts: { pass: 0, fail: 0, unknown: 0 },
  autoFails: [{ id: 'mfa', status: 'pass' }, { id: 'patch', status: 'pass' }, { id: 'eol', status: 'pass' }],
  gaps: [],
  ...over,
})

describe('lightOf', () => {
  test('red when anything fails', () => assert.equal(lightOf({ pass: 9, fail: 1, unknown: 3 }), 'red'))
  test('amber when nothing fails but some are unknown', () => assert.equal(lightOf({ pass: 9, fail: 0, unknown: 1 }), 'amber'))
  test('green when every check passes', () => assert.equal(lightOf({ pass: 9, fail: 0, unknown: 0 }), 'green'))
})

describe('headline', () => {
  test('puts failing must-pass checks first', () => {
    const a = assessment({ counts: { pass: 1, fail: 3, unknown: 2 }, autoFails: [{ status: 'fail' }, { status: 'pass' }, { status: 'pass' }] })
    assert.equal(headline(a), '1 must-pass check fails. Fix it first: each one fails the assessment on its own.')
  })
  test('then other failures', () => assert.equal(headline(assessment({ counts: { pass: 1, fail: 2, unknown: 0 } })), '2 checks fail. Fix them before you submit.'))
  test('then unanswered checks', () => assert.equal(headline(assessment({ counts: { pass: 1, fail: 0, unknown: 1 } })), "Nothing fails, but 1 check isn't answered yet."))
  test('and ready when all pass', () => assert.equal(headline(assessment({ isReady: true, counts: { pass: 5, fail: 0, unknown: 0 } })), 'Every check passes. You are ready for the assessment.'))
})

describe('nextStep', () => {
  test('is the first failing check, with its fix and owner, even after an unknown one', () => {
    const gaps = [view('a', 'unknown'), view('b', 'fail', { result: { fix: 'Turn on MFA.', owner: 'Sam' } })]
    assert.equal(nextStep(assessment({ gaps })), 'Next: Turn on MFA. (Sam)')
  })
  test('falls back to the check text when no fix is set', () => assert.equal(nextStep(assessment({ gaps: [view('b', 'fail')] })), 'Next: Check b'))
  test('asks for an answer when nothing fails', () => assert.equal(nextStep(assessment({ gaps: [view('a', 'unknown')] })), 'Next: answer "Check a"'))
  test('is nothing when there are no gaps', () => assert.equal(nextStep(assessment()), undefined))
})

describe('byUrgency', () => {
  test('orders fail, unknown, pass and keeps rules order within each', () => {
    const ordered = byUrgency([view('1', 'pass'), view('2', 'unknown'), view('3', 'fail'), view('4', 'unknown'), view('5', 'fail')])
    assert.deepEqual(ordered.map(v => v.check.id), ['3', '5', '2', '4', '1'])
  })
})

describe('countsText', () => {
  test('leaves out the zeros', () => assert.equal(countsText({ pass: 3, fail: 0, unknown: 2 }), '2 unknown · 3 pass'))
  test('shows all three when present, fail first', () => assert.equal(countsText({ pass: 1, fail: 1, unknown: 1 }), '1 fail · 1 unknown · 1 pass'))
})
