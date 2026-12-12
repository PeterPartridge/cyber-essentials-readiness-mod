// The chat text of /ce-status. Values from the state file are escaped with md().

import type { Assessment, CheckView } from '../types'
import { advisoryLine } from './advisories'
import { formatDate, plural, statusLabel } from './format'
import { md } from './text'
import { renewalTimeline, stepLabel } from './timeline'
import { renewalText, verdictText } from './verdict'

/** Reads `owner Sam Jones` or `owner "Sam Jones"`; anything else is no filter. */
export const parseOwner = (args: string): string | undefined => {
  const match = /^\s*owner\s+(.+?)\s*$/i.exec(args)
  return match?.[1]?.replace(/^"(.*)"$/, '$1').trim() || undefined
}

const gapLine = (view: CheckView): string => {
  const result = view.result
  const who = result?.owner ? ` · owner ${md(result.owner)}` : ' · no owner'
  const fix = result?.fix ? `\n  Fix: ${md(result.fix)}` : ''
  return `- **${statusLabel(view.status)}**${view.check.autoFail ? ' (auto-fail)' : ''} \`${view.check.id}\` ${md(view.check.text)}${who}${fix}`
}

export const statusReport = (a: Assessment, owner?: string): string => {
  const lines = [
    `## Cyber Essentials${a.target === 'ce-plus' ? ' Plus' : ''} readiness: ${md(a.organisation)}`,
    `Requirements v${a.rulesVersion} (${md(a.questionSet)})${a.lastCheckedAt ? ` · checked ${formatDate(a.lastCheckedAt)}` : ''}${renewalText(a) ? ` · ${renewalText(a)}` : ''}`,
    '',
    `**${a.isReady ? '✓' : '✗'} ${verdictText(a)}**`,
    '',
    '**Auto-fails**',
    ...a.autoFails.map(tile => `- ${statusLabel(tile.status)} ${tile.name}`),
  ]
  for (const warning of a.warnings) lines.push('', `! ${md(warning)}`)
  if (owner === undefined) {
    const top = a.gaps.slice(0, 5)
    lines.push('', top.length === 0 ? 'No gaps.' : `**Top ${top.length} of ${plural(a.gaps.length, 'gap')}**`, ...top.map(gapLine))
  } else {
    const mine = a.gaps.filter(view => (view.result?.owner ?? '').toLowerCase() === owner.toLowerCase())
    lines.push('', `**Gaps owned by ${md(owner)}: ${mine.length}**`, ...mine.map(gapLine))
    const unowned = a.gaps.filter(view => !view.result?.owner).length
    if (unowned > 0) lines.push('', `${plural(unowned, 'gap')} ${unowned === 1 ? 'has' : 'have'} no owner yet.`)
  }
  if (a.advisories.length > 0) {
    lines.push('', `**Worth checking (${a.advisories.length})**`, ...a.advisories.map(advisory => `- ${md(advisoryLine(advisory))}`))
  }
  const steps = renewalTimeline(a.renewal)
  if (steps.length > 0) lines.push('', '**Renewal timeline**', ...steps.map(step => `- ${stepLabel(step)}`))
  return lines.join('\n')
}

/** The rules' checks as a Markdown list, by control, with each check's current status. */
export const checksList = (a: Assessment): string =>
  a.controls
    .map(control =>
      [
        `### ${control.name}`,
        ...control.checks.map(
          view =>
            `- \`${view.check.id}\`${view.check.autoFail ? ' **AUTO-FAIL**' : ''}${view.check.ref ? ` (${view.check.ref})` : ''}: ${view.check.text} _Evidence: ${view.check.evidenceHint}._ Now: ${statusLabel(view.status)}`,
        ),
      ].join('\n'),
    )
    .join('\n\n')
