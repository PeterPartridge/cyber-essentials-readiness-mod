import assert from 'node:assert/strict'
import { test } from 'node:test'

import { parseOwner, statusReport } from '../../src/reports.ts'
import { fenced, fill, md, unfilled } from '../../src/text.ts'
import { assess } from '../../src/verdict.ts'
import { readJson } from './helpers.mjs'

const rules = readJson('rules/v3.3.json')
const sample = () => assess(rules, readJson('fixtures/sample-not-ready.json'), '2026-12-12')

test('/ce-status shows the verdict, the three auto-fails and the top five gaps, auto-fails first', () => {
  const text = statusReport(sample())
  assert.match(text, /✗ Not ready: 3 failing, 23 unknown/)
  assert.match(text, /✗ FAIL Cloud MFA/)
  assert.match(text, /\*\*Top 5 of 26 gaps\*\*/)
  const ids = [...text.matchAll(/`([a-z0-9-]+)`/g)].map(match => match[1])
  assert.deepEqual(ids, ['af-unsupported-software', 'af-cloud-mfa-admins', 'af-cloud-mfa-users', 'uac-separate-admin-accounts', 'fw-default-password-changed'])
})

test('the owner filter lists only that owner\'s gaps, ignoring case and quotes', () => {
  assert.equal(parseOwner('owner "Sam Jones"'), 'Sam Jones')
  assert.equal(parseOwner('  OWNER sam jones '), 'sam jones')
  assert.equal(parseOwner(''), undefined)
  assert.equal(parseOwner('owner'), undefined)
  const text = statusReport(sample(), 'sam jones')
  assert.match(text, /Gaps owned by sam jones: 3/)
  assert.doesNotMatch(text, /af-cloud-mfa-users/)
})

test('values from the state file cannot become links or markup in the chat', () => {
  assert.equal(md('[click](javascript:x) <b>*hi*</b>'), '\\[click\\]\\(javascript:x\\) \\<b\\>\\*hi\\*\\</b\\>')
  const a = sample()
  a.organisation = '[evil](https://example.com)'
  assert.doesNotMatch(statusReport(a), /\[evil\]\(https/)
})

test('fill leaves unknown placeholders so a test can find them', () => {
  assert.equal(fill('{{a}} and {{b}}', { a: 'x' }), 'x and {{b}}')
  assert.deepEqual(unfilled('{{a}} and {{b}}'), ['a', 'b'])
})

test('/ce-status lists what is worth checking and the renewal timeline', () => {
  const text = statusReport(sample())
  assert.match(text, /\*\*Worth checking \(1\)\*\*\n- Scope: Employee-owned/)
  assert.match(text, /\*\*Renewal timeline\*\*\n- ▶ 90 days: Re-run \/ce-check/)
})

test('/ce-status escapes state values inside advisories', () => {
  const state = readJson('fixtures/all-pass.json')
  state.inventory.cloudServices[0].name = '[evil](https://x.test)'
  state.inventory.cloudServices[0].mfaUsers = 'off'
  const text = statusReport(assess(rules, state, '2026-12-12'))
  assert.match(text, /Contradiction/)
  assert.doesNotMatch(text, /\[evil\]\(https/)
})

test('fenced uses three backticks for plain text', () => assert.equal(fenced('a', 'json'), '```json\na\n```'))

test('fenced uses a longer fence than any run of backticks inside', () => {
  assert.equal(fenced('x\n```\ny'), '````\nx\n```\ny\n````')
  assert.ok(fenced('`````').startsWith('``````\n'))
})
