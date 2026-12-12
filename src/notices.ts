// What the status line says and which toasts fire, from one snapshot to the
// next. Pure: the engine calls live in live.ts.

import type { Assessment, AutoFailRuleId, Snapshot, Status } from '../types'
import { formatDate, plural } from './format'
import { statusLine } from './verdict'

export type AutoFailSeen = Partial<Record<AutoFailRuleId, Status>>

/** The status line for a snapshot; undefined hides it (no state file yet). */
export const statusFor = (snapshot: Snapshot): string | undefined => {
  switch (snapshot.kind) {
    case 'ok':
      return statusLine(snapshot.assessment)
    case 'invalid':
      return 'CE · readiness file invalid'
    case 'no-rules':
      return 'CE · rules file broken'
    default:
      return undefined
  }
}

/** The auto-fail statuses a snapshot shows: every one UNKNOWN without a usable state file. */
export const autoFailsOf = (snapshot: Snapshot): AutoFailSeen =>
  snapshot.kind === 'ok' ? Object.fromEntries(snapshot.assessment.autoFails.map(tile => [tile.id, tile.status])) : {}

/**
 * One toast naming every auto-fail that is FAIL now and was not before, or
 * undefined. `before` null means nothing was seen yet in this session: that
 * first look sets the baseline and toasts nothing, so opening a project that
 * already fails does not toast at every start.
 */
export const autoFailToast = (before: AutoFailSeen | null, snapshot: Snapshot): string | undefined => {
  if (before === null || snapshot.kind !== 'ok') return undefined
  const newly = snapshot.assessment.autoFails.filter(tile => tile.status === 'fail' && before[tile.id] !== 'fail')
  if (newly.length === 0) return undefined
  return `✗ Cyber Essentials auto-fail: ${newly.map(tile => tile.name).join(', ')} now ${newly.length === 1 ? 'fails' : 'fail'}. This alone fails the assessment.`
}

/** 30 or 60 when renewal is that close (30 wins), else undefined. Past expiry: undefined. */
export const renewalThreshold = (assessment: Assessment): 30 | 60 | undefined => {
  const days = assessment.renewal?.daysRemaining
  if (days === undefined || days < 0) return undefined
  return days <= 30 ? 30 : days <= 60 ? 60 : undefined
}

/** Where a shown renewal toast is remembered, so each fires once per certificate. */
export const renewalKey = (assessment: Assessment, threshold: 30 | 60): string =>
  `renewal-toast:${assessment.organisation}:${assessment.renewal?.expiresOn}:${threshold}`

export const renewalToast = (assessment: Assessment): string =>
  `Cyber Essentials certificate renews on ${formatDate(assessment.renewal!.expiresOn)}: ${plural(assessment.renewal!.daysRemaining, 'day')} left.`
