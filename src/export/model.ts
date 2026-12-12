// What the evidence pack says, worked out once; the Word pack and the
// Markdown report are two renderings of it.

import type { Assessment, Attachment, CheckView, State, Status } from '../../types'
import { formatDate, oneLine } from '../format'
import { verdictText } from '../verdict'
import { looksLikeImage } from './images'

export const NOT_A_CERTIFICATE = 'Preparation aid only. Not a certificate. Answers must be confirmed in the official assessment.'
export const HEADER_TEXT = 'Confidential: security evidence'

export type Table = { columns: string[]; rows: string[][] }

export type CheckBlock = {
  id: string
  heading: string
  ref: string
  requirement: string
  answer: string
  status: Status
  isAutoFail: boolean
  evidence: string
  source: string
  query: string
  verifiedBy: string
  images: (Attachment & { note?: string })[]
  files: (Attachment & { note?: string })[]
  gap: { fix: string; owner: string; effort: string } | undefined
}

export type PackModel = {
  title: string
  fileName: string
  cover: [string, string][]
  verdict: string
  isReady: boolean
  autoFails: Table & { statuses: Status[] }
  controls: { name: string; checks: CheckBlock[] }[]
  gaps: Table
  inventory: { title: string; table: Table }[]
  prompts: { title: string; text: string }[]
}

const or = (value: string | undefined, fallback: string): string => (value && value.trim() !== '' ? value : fallback)
const yesNo = (value: boolean | undefined): string => (value === undefined ? 'UNKNOWN' : value ? 'Yes' : 'No')
export const STATUS_WORD: Record<Status, string> = { pass: 'PASS', fail: 'FAIL', unknown: 'UNKNOWN' }

/** A file name any system accepts: no path separators, no control or reserved characters. */
export const safeFileName = (text: string): string =>
  text.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'organisation'

const sourceText = (view: CheckView): string => {
  const source = view.result?.source
  if (!source?.kind) return 'Not recorded'
  return [source.kind, source.detail, source.at ? `at ${source.at}` : undefined].filter(Boolean).join(' · ')
}

const block = (view: CheckView, notes: Readonly<Record<string, string>>): CheckBlock => {
  const result = view.result
  const attachments = (result?.attachments ?? []).map(attachment => ({ ...attachment, note: notes[attachment.path] }))
  return {
    id: view.check.id,
    heading: view.check.text,
    ref: or(view.check.ref, 'Not given'),
    requirement: view.check.text,
    answer: or(result?.answer, 'Not written yet'),
    status: view.status,
    isAutoFail: view.check.autoFail,
    evidence: or(result?.evidence, 'None recorded'),
    source: sourceText(view),
    query: or(result?.source?.query, ''),
    verifiedBy: or(result?.verifiedBy, 'Not verified'),
    images: attachments.filter(attachment => looksLikeImage(attachment.path)),
    files: attachments.filter(attachment => !looksLikeImage(attachment.path)),
    gap:
      view.status === 'pass'
        ? undefined
        : { fix: or(result?.fix, 'Not set'), owner: or(result?.owner, 'Not set'), effort: or(result?.effort, 'Not set') },
  }
}

export type PackInput = {
  assessment: Assessment
  state: State
  /** YYYY-MM-DD */
  generatedOn: string
  /** Why an attachment could not be embedded, by its path. */
  notes?: Readonly<Record<string, string>>
  /** Agent prompts saved by /ce-prompts. */
  prompts?: readonly { title: string; text: string }[]
}

export const packModel = ({ assessment: a, state, generatedOn, notes = {}, prompts = [] }: PackInput): PackModel => {
  const organisation = state.organisation ?? {}
  const scope = organisation.scope === 'partial' ? 'Partial' : organisation.scope === 'whole' ? 'Whole organisation' : 'Not set'
  const inventory = state.inventory ?? {}
  const queries = a.controls
    .flatMap(control => control.checks)
    .filter(view => view.result?.source?.query)
    .map(view => ({ title: `Query used for ${view.check.id}`, text: view.result!.source!.query! }))
  return {
    title: 'Cyber Essentials evidence pack',
    fileName: `Cyber Essentials evidence pack - ${safeFileName(a.organisation)} - ${generatedOn}.docx`,
    cover: [
      ['Organisation', a.organisation],
      ['Legal entities', or((organisation.legalEntities ?? []).join(', '), 'Not listed')],
      ['Scope', organisation.scope === 'partial' ? `${scope}: ${or(organisation.scopeJustification, 'no justification given')}` : scope],
      ['Requirements', `v${a.rulesVersion} (${a.questionSet} question set)`],
      ['Generated', formatDate(generatedOn)],
      ['Verdict', verdictText(a)],
    ],
    verdict: verdictText(a),
    isReady: a.isReady,
    autoFails: {
      columns: ['Auto-fail', 'Status', 'Proof'],
      rows: a.autoFails.map(tile => {
        const worst = tile.checks.find(view => view.status === tile.status) ?? tile.checks[0]
        return [tile.name, STATUS_WORD[tile.status], oneLine(worst?.result?.evidence ?? 'No evidence recorded', 200)]
      }),
      statuses: a.autoFails.map(tile => tile.status),
    },
    controls: a.controls.map(control => ({ name: control.name, checks: control.checks.map(view => block(view, notes)) })),
    gaps: {
      columns: ['Check ID', 'Control', 'Status', 'Auto-fail', 'Fix', 'Owner', 'Effort'],
      rows: a.gaps.map(view => [
        view.check.id,
        view.controlName,
        STATUS_WORD[view.status],
        view.check.autoFail ? 'Yes' : 'No',
        or(view.result?.fix, 'Not set'),
        or(view.result?.owner, 'Not set'),
        or(view.result?.effort, '-'),
      ]),
    },
    inventory: [
      {
        title: 'Devices',
        table: {
          columns: ['Type', 'Owner', 'Operating system', 'Version', 'Count'],
          rows: (inventory.devices ?? []).map(d => [d.type, or(d.owner, 'UNKNOWN'), or(d.os, 'UNKNOWN'), or(d.osVersion, 'UNKNOWN'), String(d.count ?? 'UNKNOWN')]),
        },
      },
      {
        title: 'Cloud services',
        table: {
          columns: ['Service', 'Offers MFA', 'MFA for users', 'MFA for admins'],
          rows: (inventory.cloudServices ?? []).map(c => [c.name, yesNo(c.mfaAvailable), or(c.mfaUsers, 'unknown'), or(c.mfaAdmins, 'unknown')]),
        },
      },
      {
        title: 'Network devices',
        table: {
          columns: ['Type', 'Issued by the organisation', 'Firmware'],
          rows: (inventory.networkDevices ?? []).map(n => [n.type, yesNo(n.issuedByOrg), or(n.firmware, 'UNKNOWN')]),
        },
      },
      {
        title: 'Software',
        table: {
          columns: ['Name', 'Version', 'Supported by vendor'],
          rows: (inventory.software ?? []).map(s => [s.name, or(s.version, 'UNKNOWN'), yesNo(s.supported)]),
        },
      },
    ],
    prompts: [...prompts, ...queries],
  }
}
