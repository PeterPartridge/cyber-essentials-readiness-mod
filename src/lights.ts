// The pane's traffic lights. Red: something fails. Amber: nothing fails, but
// some checks are still unknown. Green: every check passes. A light is always
// drawn with its word (RED, AMBER, GREEN) beside the colour, never colour alone.

import type { Assessment, CheckView, Counts, Status } from '../types'
import { oneLine, plural } from './format'

export type Light = 'red' | 'amber' | 'green'

export const LIGHT: Record<Light, { word: string; color: 'error' | 'warning' | 'success' }> = {
  red: { word: 'RED', color: 'error' },
  amber: { word: 'AMBER', color: 'warning' },
  green: { word: 'GREEN', color: 'success' },
}

export const lightOf = (counts: Counts): Light => (counts.fail > 0 ? 'red' : counts.unknown > 0 ? 'amber' : 'green')

export const lightLabel = (light: Light): string => `● ${LIGHT[light].word}`

/** What the overall light means for this organisation, in one sentence. */
export const headline = (a: Assessment): string => {
  const autoFails = a.autoFails.filter(tile => tile.status === 'fail').length
  if (autoFails > 0) {
    return `${plural(autoFails, 'must-pass check')} ${autoFails === 1 ? 'fails' : 'fail'}. Fix ${autoFails === 1 ? 'it' : 'them'} first: each one fails the assessment on its own.`
  }
  const { fail, unknown } = a.counts
  if (fail > 0) return `${plural(fail, 'check')} ${fail === 1 ? 'fails' : 'fail'}. Fix ${fail === 1 ? 'it' : 'them'} before you submit.`
  if (unknown > 0) return `Nothing fails, but ${plural(unknown, 'check')} ${unknown === 1 ? "isn't" : "aren't"} answered yet.`
  return 'Every check passes. You are ready for the assessment.'
}

/** The one thing to do next: the first failing check (auto-fails first), else the first unanswered one. */
export const nextStep = (a: Assessment): string | undefined => {
  const gap = a.gaps.find(view => view.status === 'fail') ?? a.gaps[0]
  if (gap === undefined) return undefined
  const owner = gap.result?.owner ? ` (${gap.result.owner})` : ''
  if (gap.status === 'fail') return `Next: ${oneLine(gap.result?.fix || gap.check.text, 160)}${owner}`
  return `Next: answer "${oneLine(gap.check.text, 140)}"${owner}`
}

const URGENCY: Record<Status, number> = { fail: 0, unknown: 1, pass: 2 }

/** A control's checks, failing first, then unknown, then passing; rules order within each. */
export const byUrgency = (checks: CheckView[]): CheckView[] =>
  checks.map((view, index) => ({ view, index }))
    .sort((x, y) => URGENCY[x.view.status] - URGENCY[y.view.status] || x.index - y.index)
    .map(({ view }) => view)

/** "1 fail · 2 unknown · 3 pass", leaving out the zeros. */
export const countsText = (counts: Counts): string =>
  [
    counts.fail > 0 ? `${counts.fail} fail` : '',
    counts.unknown > 0 ? `${counts.unknown} unknown` : '',
    counts.pass > 0 ? `${counts.pass} pass` : '',
  ]
    .filter(Boolean)
    .join(' · ')
