import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { buildPrompt, NO_GUESSING, parseTemplate, READ_ONLY, REPO_DATA, selectChecks } from '../../src/prompts.ts'
import { allChecks } from '../../src/rules.ts'
import { list, readJson, readText } from './helpers.mjs'

const rules = readJson('rules/v3.3.json')
const names = list('prompts').filter(name => name.endsWith('.md')).map(name => name.slice(0, -3))
const templates = Object.fromEntries(names.map(name => [name, parseTemplate(name, readText(`prompts/${name}.md`))]))
const REQUIRED = ['fw-inbound', 'entra-mfa', 'admin-roles', 'vm-patching', 'defender', 'intune', 'iac-inbound', 'cloud-services', 'generic']

/** The seven prompt rules, as checks on one generated prompt. Each returns the rules it breaks. */
export const brokenRules = (prompt, template) => {
  const broken = []
  if (!prompt.includes('evidence gathering for a Cyber Essentials readiness check')) broken.push(1)
  if (!/## Scope\n(- .*<[^>]+>.*\n)+/.test(prompt)) broken.push(2)
  if (!prompt.includes(READ_ONLY)) broken.push(3)
  if (!/```[a-z]*\n[\s\S]+?\n```/.test(prompt) && !prompt.includes('state it exactly')) broken.push(4)
  if (!/CSV or Markdown table with exactly these columns: .+ \| .+/.test(prompt) || !prompt.includes('exact query') || !prompt.includes('date and time')) broken.push(5)
  if (!prompt.includes(NO_GUESSING)) broken.push(6)
  if ((template.target === 'repo' || template.target === 'any') && !prompt.includes(REPO_DATA)) broken.push(7)
  return broken
}

describe('templates', () => {
  for (const name of REQUIRED) test(`${name} is shipped`, () => assert.ok(names.includes(name)))
  for (const name of names) {
    test(`${name} parses and its prompt meets all seven rules`, () => {
      const template = templates[name]
      assert.equal(typeof template, 'object', template)
      assert.deepEqual(brokenRules(buildPrompt(template, allChecks(rules).slice(0, 1), '3.3'), template), [])
    })
  }
  test('every agentPromptTemplate in the rules names a shipped template', () => {
    for (const check of allChecks(rules)) {
      if (check.agentPromptTemplate !== null) assert.ok(names.includes(check.agentPromptTemplate), `${check.id} → ${check.agentPromptTemplate}`)
    }
  })
})

describe('the rule checks can fail', () => {
  const template = templates['fw-inbound']
  const good = buildPrompt(template, allChecks(rules).slice(0, 1), '3.3')
  test('dropping the read-only sentence breaks rule 3', () => assert.deepEqual(brokenRules(good.replace(READ_ONLY, ''), template), [3]))
  test('dropping UNKNOWN guidance breaks rule 6', () => assert.deepEqual(brokenRules(good.replace(NO_GUESSING, ''), template), [6]))
  test('a repo prompt without the data warning breaks rule 7', () => {
    const repo = templates['iac-inbound']
    assert.deepEqual(brokenRules(buildPrompt(repo, [], '3.3').replace(REPO_DATA, ''), repo), [7])
  })
  test('a broken header is reported, not thrown', () => {
    assert.match(parseTemplate('x', 'no header'), /no --- header/)
    assert.match(parseTemplate('x', '---\ntitle: X\ntarget: mars\ncolumns: a | b\n---\nbody'), /target "mars"/)
  })
})

describe('selectChecks', () => {
  test('cloud-mfa picks both MFA checks under entra-mfa (acceptance 3)', () => {
    const picked = selectChecks('cloud-mfa', rules, names)
    assert.deepEqual(picked.groups.map(group => [group.template, group.checks.map(check => check.id)]), [
      ['entra-mfa', ['af-cloud-mfa-users', 'af-cloud-mfa-admins']],
    ])
    const prompt = buildPrompt(templates['entra-mfa'], picked.groups[0].checks, '3.3')
    assert.deepEqual(brokenRules(prompt, templates['entra-mfa']), [])
  })
  test('a control name, a check id, all, and a template name', () => {
    assert.equal(selectChecks('Firewalls', rules, names).groups.flatMap(group => group.checks).length, 6)
    assert.deepEqual(selectChecks('sc-auto-run-disabled', rules, names).groups.map(group => group.template), ['intune'])
    assert.equal(selectChecks('all', rules, names).groups.flatMap(group => group.checks).length, allChecks(rules).length)
    assert.deepEqual(selectChecks('cloud-services', rules, names), { groups: [{ template: 'cloud-services', checks: [] }] })
  })
  test('checks with no template use the generic one', () => {
    assert.deepEqual(selectChecks('uac-account-approval', rules, names).groups.map(group => group.template), ['generic'])
  })
  test('nothing matching, or nothing asked, is a message', () => {
    assert.match(selectChecks('nonsense', rules, names).error, /No check/)
    assert.match(selectChecks('  ', rules, names).error, /Say which checks/)
  })
})
