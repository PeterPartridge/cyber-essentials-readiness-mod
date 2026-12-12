import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { advisoriesText, SECRET_PATTERNS } from '../../src/advisories.ts'
import { renewalTimeline } from '../../src/timeline.ts'
import { assess } from '../../src/verdict.ts'
import { clone, readJson } from './helpers.mjs'

const rules = readJson('rules/v3.3.json')
const allPass = readJson('fixtures/all-pass.json')
const TODAY = '2026-12-12'
const advise = (state) => assess(rules, state, TODAY).advisories
const kinds = (state) => advise(state).map(a => `${a.kind}${a.checkId ? `:${a.checkId}` : ''}`)
const result = (state, id) => state.results.find(r => r.checkId === id)

describe('advisories', () => {
  test('a sound, all-pass state raises none', () => assert.deepEqual(advise(allPass), []))

  test('PASS on admin MFA while the inventory says partial is a contradiction', () => {
    const state = clone(allPass)
    state.inventory.cloudServices[0].mfaAdmins = 'partial'
    assert.deepEqual(kinds(state), ['contradiction:af-cloud-mfa-admins'])
    assert.match(advise(state)[0].text, /Microsoft 365 \(partial\)/)
  })

  test('a service with no MFA to offer is not a contradiction', () => {
    const state = clone(allPass)
    state.inventory.cloudServices.push({ name: 'Legacy app', mfaAvailable: false, mfaUsers: 'off', mfaAdmins: 'off' })
    assert.deepEqual(advise(state), [])
  })

  test('PASS on unsupported software while the inventory lists some is a contradiction', () => {
    const state = clone(allPass)
    state.inventory.software.push({ name: 'Windows Server', version: '2012 R2', supported: false })
    assert.deepEqual(kinds(state), ['contradiction:af-unsupported-software'])
  })

  test('evidence over 90 days old is stale, and patching evidence after 14', () => {
    const state = clone(allPass)
    result(state, 'fw-boundary-protection').source = { kind: 'person', at: '2026-09-01T00:00:00Z' }
    result(state, 'af-patch-14-days').source = { kind: 'tool', at: '2026-11-20T00:00:00Z' }
    result(state, 'sum-auto-updates').source = { kind: 'tool', at: '2026-11-20T00:00:00Z' }
    assert.deepEqual(kinds(state), ['stale:fw-boundary-protection', 'stale:af-patch-14-days'])
  })

  test('PASS with no written answer is flagged', () => {
    const state = clone(allPass)
    result(state, 'mp-kept-up-to-date').answer = '  '
    assert.deepEqual(kinds(state), ['no-answer:mp-kept-up-to-date'])
  })

  const secrets = {
    'a private key': '-----BEGIN RSA PRIVATE KEY-----',
    'an AWS access key': 'key AKIAABCDEFGHIJKLMNOP',
    'a GitHub token': `ghp_${'a'.repeat(36)}`,
    'a Slack token': 'xoxb-1234567890-abc',
    'a JSON Web Token': 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3In0.abcdefghijklmnop',
    'an Azure storage key or SAS signature': `https://x.blob.core.windows.net/c?sv=1&sig=${'A'.repeat(30)}`,
    'an Entra client secret': `abc8Q~${'x'.repeat(34)}`,
    'a password': 'password: hunter22',
  }
  test('every secret pattern has a sample here', () => {
    assert.deepEqual(Object.keys(secrets).sort(), SECRET_PATTERNS.map(p => p.name).sort())
  })
  for (const [name, sample] of Object.entries(secrets)) {
    test(`${name} in evidence is flagged as a possible secret`, () => {
      const state = clone(allPass)
      result(state, 'uac-password-protection').evidence = `Exported: ${sample}`
      const found = advise(state)
      assert.deepEqual(found.map(a => a.kind), ['secret'])
      assert.match(found[0].text, new RegExp(name))
    })
  }
  test('talking about passwords is not a secret', () => {
    const state = clone(allPass)
    result(state, 'uac-password-protection').evidence = 'Password policy: 12 characters minimum, MFA on.'
    assert.deepEqual(advise(state), [])
  })

  test('scope: partial with no justification, no services, no entities, home routers, employee devices', () => {
    const state = clone(allPass)
    state.organisation.scope = 'partial'
    state.organisation.legalEntities = []
    state.inventory.cloudServices = []
    state.inventory.networkDevices = [{ type: 'router', issuedByOrg: false }]
    state.inventory.devices.push({ type: 'mobile', owner: 'employee', count: 3 })
    result(state, 'sc-device-unlock').status = 'unknown'
    const texts = advise(state).filter(a => a.kind === 'scope').map(a => a.text)
    assert.equal(texts.length, 5)
    for (const pattern of [/Partial scope/, /No cloud services/, /No legal entities/, /home routers/, /Employee-owned/]) {
      assert.ok(texts.some(text => pattern.test(text)), String(pattern))
    }
  })

  test('advisoriesText lists them, or says none were found', () => {
    assert.equal(advisoriesText({ advisories: [] }), '- None found.')
    assert.equal(advisoriesText({ advisories: [{ kind: 'stale', checkId: 'x', text: 'Old.' }] }), '- Stale evidence (x): Old.')
  })
})

describe('renewal timeline', () => {
  const at = (daysRemaining) => renewalTimeline({ expiresOn: '2027-01-01', daysRemaining })
  const states = (daysRemaining) => at(daysRemaining).map(step => `${step.days}:${step.state}`)
  test('hidden when over 90 days away or no date', () => {
    assert.deepEqual(at(91), [])
    assert.deepEqual(renewalTimeline(undefined), [])
  })
  test('at 90 days the first step is now', () => assert.deepEqual(states(90), ['90:now', '60:later', '30:later', '0:later']))
  test('at 45 days the 60-day step is now', () => assert.deepEqual(states(45), ['90:done', '60:now', '30:later', '0:later']))
  test('at 30 days the 30-day step is now', () => assert.deepEqual(states(30), ['90:done', '60:done', '30:now', '0:later']))
  test('once expired, expiry is now', () => assert.deepEqual(states(-3), ['90:done', '60:done', '30:done', '0:now']))
})
