// Advisories: what an assessor would query that the mod can spot by itself.
// They never change a status; they say where to look.

import type { Advisory, Assessment, CheckView, State } from '../types'
import { daysBetween, plural } from './format'

export const STALE_DAYS = 90
export const PATCH_STALE_DAYS = 14

/** Patterns of credentials that must never be in the state file. Best effort, not a guarantee. */
export const SECRET_PATTERNS: readonly { name: string; pattern: RegExp }[] = [
  { name: 'a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'an AWS access key', pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'a GitHub token', pattern: /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { name: 'a Slack token', pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { name: 'a JSON Web Token', pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { name: 'an Azure storage key or SAS signature', pattern: /AccountKey=[A-Za-z0-9+/=]{20,}|[?&]sig=[A-Za-z0-9%+/=]{20,}/ },
  { name: 'an Entra client secret', pattern: /\b[A-Za-z0-9_.-]{3}8Q~[A-Za-z0-9_.~-]{31,}/ },
  { name: 'a password', pattern: /\b(password|passwd|pwd|passcode)\s*[:=]\s*\S{4,}/i },
]

const has = (views: readonly CheckView[], id: string, status: string): boolean =>
  views.some(view => view.check.id === id && view.status === status)

const textsOf = (view: CheckView): string[] => {
  const r = view.result
  return r ? [r.evidence, r.answer, r.fix, r.owner, r.verifiedBy, r.source?.detail, r.source?.query].filter((t): t is string => !!t) : []
}

export const advisories = (a: Pick<Assessment, 'controls'>, state: State | undefined, today: string): Advisory[] => {
  const out: Advisory[] = []
  const views = a.controls.flatMap(control => control.checks)
  const services = state?.inventory?.cloudServices ?? []

  // The inventory contradicts a PASS.
  for (const [checkId, field, who] of [
    ['af-cloud-mfa-users', 'mfaUsers', 'users'],
    ['af-cloud-mfa-admins', 'mfaAdmins', 'admins'],
  ] as const) {
    const gaps = services.filter(service => service.mfaAvailable !== false && service[field] !== 'on')
    if (has(views, checkId, 'pass') && gaps.length > 0) {
      out.push({
        kind: 'contradiction',
        checkId,
        text: `Marked PASS, but the inventory shows MFA for ${who} is not on for ${gaps.map(service => `${service.name} (${service[field] ?? 'unknown'})`).join(', ')}.`,
      })
    }
  }
  const unsupported = (state?.inventory?.software ?? []).filter(item => item.supported === false)
  if (has(views, 'af-unsupported-software', 'pass') && unsupported.length > 0) {
    out.push({
      kind: 'contradiction',
      checkId: 'af-unsupported-software',
      text: `Marked PASS, but the inventory lists unsupported software: ${unsupported.map(item => `${item.name} ${item.version ?? ''}`.trim()).join(', ')}. It passes only if that sits in a sub-set with all internet traffic blocked.`,
    })
  }

  for (const view of views) {
    const result = view.result
    const at = result?.source?.at
    if (at && view.status === 'pass') {
      const age = -daysBetween(today, at.slice(0, 10))
      const limit = view.check.autoFailRule === 'patch-14-days' ? PATCH_STALE_DAYS : STALE_DAYS
      if (age > limit) {
        out.push({ kind: 'stale', checkId: view.check.id, text: `Evidence is ${plural(age, 'day')} old (over ${limit}). Gather it again before the assessment.` })
      }
    }
    if (view.status === 'pass' && !result?.answer?.trim()) {
      out.push({ kind: 'no-answer', checkId: view.check.id, text: 'Marked PASS, but no answer is written for the assessment.' })
    }
    for (const found of SECRET_PATTERNS.filter(({ pattern }) => textsOf(view).some(text => pattern.test(text)))) {
      out.push({ kind: 'secret', checkId: view.check.id, text: `Looks like ${found.name}. Remove it from the state file, and change it if it is real.` })
    }
  }

  const organisation = state?.organisation
  if (organisation?.scope === 'partial' && !organisation.scopeJustification?.trim()) {
    out.push({ kind: 'scope', text: 'Partial scope with no justification. Say which part of the organisation is in scope and how it is separated.' })
  }
  if (state && services.length === 0) {
    out.push({ kind: 'scope', text: 'No cloud services listed. Almost every organisation uses some (email, file storage, accounting): run /ce-prompts cloud-services.' })
  }
  if (state && (organisation?.legalEntities ?? []).length === 0) {
    out.push({ kind: 'scope', text: 'No legal entities listed. The certificate names the entities it covers.' })
  }
  const notIssued = (state?.inventory?.networkDevices ?? []).filter(device => device.issuedByOrg === false)
  if (notIssued.length > 0) {
    out.push({
      kind: 'scope',
      text: `${plural(notIssued.length, 'network device')} not issued by the organisation (such as home routers): out of scope, so the devices behind ${notIssued.length === 1 ? 'it' : 'them'} need their own software firewall.`,
    })
  }
  if ((state?.inventory?.devices ?? []).some(device => device.owner === 'employee') && !has(views, 'sc-device-unlock', 'pass')) {
    out.push({ kind: 'scope', text: 'Employee-owned devices that reach organisational data are in scope: they need device locking, updates and malware protection too.' })
  }
  return out
}

const KIND_LABEL: Record<Advisory['kind'], string> = {
  contradiction: 'Contradiction',
  stale: 'Stale evidence',
  'no-answer': 'No answer',
  secret: 'Possible secret',
  scope: 'Scope',
}

export const advisoryLine = (advisory: Advisory): string =>
  `${KIND_LABEL[advisory.kind]}${advisory.checkId ? ` (${advisory.checkId})` : ''}: ${advisory.text}`

/** The advisories as a Markdown list, for /ce-validate. */
export const advisoriesText = (a: Pick<Assessment, 'advisories'>): string =>
  a.advisories.length === 0 ? '- None found.' : a.advisories.map(advisory => `- ${advisoryLine(advisory)}`).join('\n')
