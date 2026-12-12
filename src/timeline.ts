// The renewal timeline: what to do 90, 60 and 30 days before the certificate
// expires. Shown once renewal is 90 days away or less.

import type { Assessment } from '../types'

export const TIMELINE_FROM_DAYS = 90

export type Step = { days: number; text: string; state: 'done' | 'now' | 'later' }

const STEPS: readonly { days: number; text: string }[] = [
  { days: 90, text: 'Re-run /ce-check: refresh the inventory and gather fresh evidence.' },
  { days: 60, text: 'Close the gaps, and book the assessment with your certification body.' },
  { days: 30, text: 'Submit the assessment. A senior person signs off the answers.' },
  { days: 0, text: 'The certificate expires.' },
]

export const PLUS_NOTE =
  'Cyber Essentials Plus: the technical audit has to follow a current Cyber Essentials certificate within a set window. Confirm the window and book the audit with your certification body.'

/**
 * The steps, each marked done (its day has passed), now (the latest step that
 * is due) or later. Empty when there is no renewal date or it is over 90 days away.
 */
export const renewalTimeline = (renewal: Assessment['renewal']): Step[] => {
  if (!renewal || renewal.daysRemaining > TIMELINE_FROM_DAYS) return []
  const due = STEPS.filter(step => renewal.daysRemaining <= step.days)
  const current = due[due.length - 1]
  return STEPS.map(step => ({
    ...step,
    state: step === current ? 'now' : renewal.daysRemaining <= step.days ? 'done' : 'later',
  }))
}

export const stepLabel = (step: Step): string =>
  `${step.state === 'done' ? '✓' : step.state === 'now' ? '▶' : '·'} ${step.days === 0 ? 'Expiry' : `${step.days} days`}: ${step.text}`
