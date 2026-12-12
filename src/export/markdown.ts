// ce-readiness-report.md: the pack's content as Markdown. Every value from
// the state file is escaped, so it reads as typed and cannot become markup.

import { md } from '../text'
import { HEADER_TEXT, NOT_A_CERTIFICATE, STATUS_WORD, type PackModel, type Table } from './model'

const table = ({ columns, rows }: Table): string =>
  rows.length === 0
    ? '_None recorded._'
    : [`| ${columns.map(md).join(' | ')} |`, `| ${columns.map(() => '---').join(' | ')} |`, ...rows.map(row => `| ${row.map(md).join(' | ')} |`)].join('\n')

/** A fenced block that no text inside it can close. */
const fenced = (text: string): string => {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map(run => run[0].length))
  const fence = '`'.repeat(longest + 1)
  return `${fence}text\n${text}\n${fence}`
}

export const markdownReport = (m: PackModel): string => {
  const out: string[] = [`# ${m.title}`, '', `_${HEADER_TEXT}. ${NOT_A_CERTIFICATE}_`, '']
  for (const [label, value] of m.cover) out.push(`- **${label}:** ${md(value)}`)
  out.push('', '## Auto-fails', '', table(m.autoFails))
  for (const control of m.controls) {
    out.push('', `## ${md(control.name)}`)
    for (const check of control.checks) {
      out.push(
        '',
        `### ${md(check.heading)}`,
        '',
        `- **Check ID:** \`${check.id}\`${check.isAutoFail ? ' (auto-fail)' : ''}`,
        `- **Ref:** ${md(check.ref)}`,
        `- **Status:** ${STATUS_WORD[check.status]}`,
        `- **Our answer:** ${md(check.answer)}`,
        `- **Proof of compliance:** ${md(check.evidence)}`,
        `- **Source:** ${md(check.source)}`,
        `- **Verified by:** ${md(check.verifiedBy)}`,
      )
      if (check.query) out.push('- **Exact query:**', '', fenced(check.query), '')
      for (const file of [...check.images, ...check.files]) {
        out.push(`- **Attachment:** ${md(file.path)}${file.caption ? ` (${md(file.caption)})` : ''}${file.note ? `: ${md(file.note)}` : ''}`)
      }
      if (check.gap) out.push(`- **Gap and fix:** ${md(check.gap.fix)} · owner ${md(check.gap.owner)} · effort ${md(check.gap.effort)}`)
    }
  }
  out.push('', '## Gap list', '', table(m.gaps), '', '## Appendix A: scope inventory')
  for (const section of m.inventory) out.push('', `### ${section.title}`, '', table(section.table))
  out.push('', '## Appendix B: agent prompts and queries used')
  if (m.prompts.length === 0) out.push('', '_None recorded._')
  for (const prompt of m.prompts) out.push('', `### ${md(prompt.title)}`, '', fenced(prompt.text))
  out.push(
    '',
    '## Sign-off',
    '',
    'I confirm that the answers in the official assessment will be checked and approved by me before submission.',
    '',
    '- Name: ____________________',
    '- Role: ____________________',
    '- Date: ____________________',
    '- Signature: ____________________',
    '',
    `**${NOT_A_CERTIFICATE}**`,
    '',
  )
  return out.join('\n')
}
