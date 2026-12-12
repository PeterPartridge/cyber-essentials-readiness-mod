import { allChecks, compareVersions } from './rules'
import type { AutoFailRuleId, Check, ControlId, Result, Rules, State, Status } from './types'

export type CheckView = {
  check: Check
  controlId: ControlId
  controlName: string
  status: Status
  result: Result | undefined
}

export type Counts = { pass: number; fail: number; unknown: number }

export type ControlView = { id: ControlId; name: string; counts: Counts; checks: CheckView[] }

export type AutoFailView = { id: AutoFailRuleId; name: string; status: Status; checks: CheckView[] }

export type ScopeView = {
  scope: 'whole' | 'partial' | 'unknown'
  devices: { type: string; owner: string; count: number }[]
  deviceTotal: number
  cloudServices: number
  networkDevices: number
  legalEntities: number
}

export type Assessment = {
  rulesVersion: string
  questionSet: string
  organisation: string
  lastCheckedAt: string | undefined
  renewal: { expiresOn: string; daysRemaining: number } | undefined
  certificateStatus: 'none' | 'active' | 'expired' | 'unknown'
  isReady: boolean
  counts: Counts
  autoFails: AutoFailView[]
  controls: ControlView[]
  /** FAIL and UNKNOWN checks: auto-fails first, then FAIL before UNKNOWN, then rules order. */
  gaps: CheckView[]
  scope: ScopeView
  /** Plain-English warnings: older rules, results naming no known check. */
  warnings: string[]
}

const DAY_MS = 86_400_000

/** Whole days from `today` (YYYY-MM-DD) to `date` (YYYY-MM-DD); negative once past. */
export const daysBetween = (today: string, date: string): number =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS)

const tally = (views: readonly CheckView[]): Counts => ({
  pass: views.filter(view => view.status === 'pass').length,
  fail: views.filter(view => view.status === 'fail').length,
  unknown: views.filter(view => view.status === 'unknown').length,
})

/** The worst status: any FAIL fails, then any UNKNOWN, else PASS. */
const worst = (views: readonly CheckView[]): Status =>
  views.some(view => view.status === 'fail') ? 'fail' : views.some(view => view.status === 'unknown') ? 'unknown' : 'pass'

const scopeOf = (state: State | undefined): ScopeView => {
  const grouped = new Map<string, { type: string; owner: string; count: number }>()
  for (const device of state?.inventory?.devices ?? []) {
    const owner = device.owner ?? 'unknown'
    const key = `${device.type}\u0000${owner}`
    const row = grouped.get(key) ?? { type: device.type, owner, count: 0 }
    row.count += device.count ?? 0
    grouped.set(key, row)
  }
  const devices = [...grouped.values()]
  return {
    scope: state?.organisation?.scope ?? 'unknown',
    devices,
    deviceTotal: devices.reduce((sum, row) => sum + row.count, 0),
    cloudServices: state?.inventory?.cloudServices?.length ?? 0,
    networkDevices: state?.inventory?.networkDevices?.length ?? 0,
    legalEntities: state?.organisation?.legalEntities?.length ?? 0,
  }
}

/**
 * Rules plus state (or none) → the whole readiness picture. A check with no
 * result is UNKNOWN. `today` is YYYY-MM-DD.
 */
export const assess = (rules: Rules, state: State | undefined, today: string): Assessment => {
  const results = new Map((state?.results ?? []).map(result => [result.checkId, result]))
  const controls: ControlView[] = rules.controls.map(control => {
    const checks = control.checks.map(check => {
      const result = results.get(check.id)
      return { check, controlId: control.id, controlName: control.name, status: result?.status ?? 'unknown', result }
    })
    return { id: control.id, name: control.name, counts: tally(checks), checks }
  })
  const views = controls.flatMap(control => control.checks)
  const autoFails = rules.autoFailRules.map(rule => {
    const checks = views.filter(view => view.check.autoFailRule === rule.id)
    return { id: rule.id, name: rule.name, status: worst(checks), checks }
  })
  const rank = (view: CheckView): number => (view.check.autoFail ? 0 : 2) + (view.status === 'fail' ? 0 : 1)
  const gaps = views
    .map((view, order) => ({ view, order }))
    .filter(({ view }) => view.status !== 'pass')
    .sort((a, b) => rank(a.view) - rank(b.view) || a.order - b.order)
    .map(({ view }) => view)

  const warnings: string[] = []
  if (state && compareVersions(state.rulesVersion, rules.version) < 0) {
    warnings.push(`This check was made against requirements v${state.rulesVersion}. v${rules.version} is now in force: run /ce-check to review it.`)
  }
  if (state && compareVersions(state.rulesVersion, rules.version) > 0) {
    warnings.push(`This check names requirements v${state.rulesVersion}, newer than the v${rules.version} rules this mod has. Update the mod.`)
  }
  const known = new Set(allChecks(rules).map(check => check.id))
  const strays = [...results.keys()].filter(id => !known.has(id))
  if (strays.length > 0) {
    warnings.push(`${strays.length} result${strays.length === 1 ? '' : 's'} name no check in v${rules.version}: ${strays.join(', ')}.`)
  }

  const expiresOn = state?.certificate?.expiresOn
  const counts = tally(views)
  return {
    rulesVersion: rules.version,
    questionSet: rules.questionSet,
    organisation: state?.organisation?.name || 'Your organisation',
    lastCheckedAt: state?.lastCheckedAt,
    renewal: expiresOn === undefined ? undefined : { expiresOn, daysRemaining: daysBetween(today, expiresOn) },
    certificateStatus: state?.certificate?.status ?? 'unknown',
    isReady: counts.fail === 0 && counts.unknown === 0,
    counts,
    autoFails,
    controls,
    gaps,
    scope: scopeOf(state),
    warnings,
  }
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`

/** "Not ready: 3 failing, 23 unknown", or "Ready". */
export const verdictText = (assessment: Assessment): string => {
  if (assessment.isReady) return 'Ready'
  const parts = [
    assessment.counts.fail > 0 ? `${assessment.counts.fail} failing` : '',
    assessment.counts.unknown > 0 ? `${assessment.counts.unknown} unknown` : '',
  ].filter(Boolean)
  return `Not ready: ${parts.join(', ')}`
}

/** "renews in 84 days", "renewal due today", "certificate expired 3 days ago", or undefined. */
export const renewalText = (assessment: Assessment): string | undefined => {
  const days = assessment.renewal?.daysRemaining
  if (days === undefined) return undefined
  if (days > 0) return `renews in ${plural(days, 'day')}`
  if (days === 0) return 'renewal due today'
  return `certificate expired ${plural(-days, 'day')} ago`
}

/** The status line: "CE v3.3 · 1 auto-fail · 7 gaps · renews in 84 days". */
export const statusLine = (assessment: Assessment): string => {
  const failing = assessment.autoFails.filter(tile => tile.status === 'fail').length
  return [
    `CE v${assessment.rulesVersion}`,
    failing > 0 ? plural(failing, 'auto-fail') : '',
    assessment.gaps.length > 0 ? plural(assessment.gaps.length, 'gap') : 'ready',
    renewalText(assessment) ?? '',
  ]
    .filter(Boolean)
    .join(' · ')
}
