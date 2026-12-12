// The Word evidence pack. A4, 11 pt body, real heading styles (so Word's
// navigation pane and table of contents work), page numbers in the footer and
// the confidentiality header on every page. Values go in as text runs, which
// the library escapes: nothing from the state file becomes a field or a link.

import {
  AlignmentType,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TextRun,
  WidthType,
} from '../../vendor/docx.mjs'
import type { Status } from '../../types'
import { fitWidth, type ImageInfo } from './images'
import { HEADER_TEXT, NOT_A_CERTIFICATE, STATUS_WORD, type CheckBlock, type PackModel, type Table as TableModel } from './model'

export type EmbeddedImage = { bytes: Uint8Array; info: ImageInfo }

// A4 in twentieths of a point, with 2 cm margins; the text column is about 640 px across.
const PAGE = { width: 11906, height: 16838, margin: 1134 }
const MAX_IMAGE_WIDTH = 640
const STATUS_COLOUR: Record<Status, string> = { pass: '1E7B34', fail: 'B42318', unknown: '9A6700' }

const text = (value: string, options: Record<string, unknown> = {}) => new TextRun({ text: value, ...options })
const para = (value: string, options: Record<string, unknown> = {}) => new Paragraph({ children: [text(value)], ...options })
const labelled = (label: string, value: string) => new Paragraph({ children: [text(`${label}: `, { bold: true }), text(value)] })
const statusRun = (status: Status) => text(STATUS_WORD[status], { bold: true, color: STATUS_COLOUR[status] })
const heading = (value: string, level: unknown, options: Record<string, unknown> = {}) =>
  new Paragraph({ text: value, heading: level, ...options })

/** Monospace lines, one run per line so line breaks survive. */
const mono = (value: string) =>
  new Paragraph({
    style: 'Monospace',
    children: value.split(/\r?\n/).map((line, index) => new TextRun({ text: line, break: index === 0 ? 0 : 1 })),
  })

const cell = (value: string, options: Record<string, unknown> = {}) =>
  new TableCell({ children: [new Paragraph({ children: [text(value, options)] })] })

const table = ({ columns, rows }: TableModel, colour?: (row: number, column: number) => string | undefined) =>
  rows.length === 0
    ? para('None recorded.', { style: 'Note' })
    : new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ tableHeader: true, children: columns.map(column => cell(column, { bold: true })) }),
          ...rows.map((row, r) => new TableRow({ children: row.map((value, c) => cell(value, colour?.(r, c) ? { bold: true, color: colour(r, c) } : {})) })),
        ],
      })

const checkBlock = (check: CheckBlock, images: Readonly<Record<string, EmbeddedImage>>) => {
  const out: unknown[] = [
    heading(check.heading, HeadingLevel.HEADING_2),
    labelled('Check ID', `${check.id}${check.isAutoFail ? ' (auto-fail)' : ''}`),
    labelled('Ref', check.ref),
    labelled('Requirement', check.requirement),
    labelled('Our answer', check.answer),
    new Paragraph({ children: [text('Status: ', { bold: true }), statusRun(check.status)] }),
    new Paragraph({ children: [text('Proof of compliance', { bold: true })] }),
    labelled('Evidence', check.evidence),
    labelled('Source', check.source),
  ]
  if (check.query) out.push(new Paragraph({ children: [text('Exact query:', { bold: true })] }), mono(check.query))
  out.push(labelled('Verified by', check.verifiedBy))
  for (const image of check.images) {
    const embedded = images[image.path]
    if (embedded) {
      out.push(
        new Paragraph({
          children: [
            new ImageRun({
              type: embedded.info.type,
              data: embedded.bytes,
              transformation: fitWidth(embedded.info, MAX_IMAGE_WIDTH),
              altText: { name: image.path, title: image.caption ?? image.path, description: image.caption ?? image.path },
            }),
          ],
        }),
        para(image.caption ? `${image.caption} (${image.path})` : image.path, { style: 'Caption' }),
      )
    } else {
      out.push(labelled('Attachment', `${image.path}${image.note ? `: ${image.note}` : ''}`))
    }
  }
  for (const file of check.files) out.push(labelled('Attachment', `${file.path}${file.caption ? ` (${file.caption})` : ''}`))
  if (check.gap) {
    out.push(
      new Paragraph({ children: [text('Gap and fix', { bold: true })] }),
      labelled('Fix', check.gap.fix),
      labelled('Owner', check.gap.owner),
      labelled('Effort', check.gap.effort),
    )
  }
  return out
}

export const buildPack = (m: PackModel, images: Readonly<Record<string, EmbeddedImage>>) => {
  const statusColumn = (column: number, statuses: readonly Status[]) => (row: number, at: number) =>
    at === column ? STATUS_COLOUR[statuses[row]!] : undefined
  const gapStatuses = m.gaps.rows.map(row => (row[2] === 'FAIL' ? 'fail' : 'unknown') as Status)
  const children: unknown[] = [
    para(m.title, { heading: HeadingLevel.TITLE }),
    ...m.cover.map(([label, value]) =>
      label === 'Verdict'
        ? new Paragraph({ children: [text('Verdict: ', { bold: true }), text(value, { bold: true, color: STATUS_COLOUR[m.isReady ? 'pass' : 'fail'] })] })
        : labelled(label, value),
    ),
    para(NOT_A_CERTIFICATE, { style: 'Note' }),
    new Paragraph({ children: [text('Contents', { bold: true, size: 32 })], pageBreakBefore: true }),
    new TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-2' }),
    heading('Auto-fails summary', HeadingLevel.HEADING_1, { pageBreakBefore: true }),
    table(m.autoFails, statusColumn(1, m.autoFails.statuses)),
  ]
  for (const control of m.controls) {
    children.push(heading(control.name, HeadingLevel.HEADING_1, { pageBreakBefore: true }))
    for (const check of control.checks) children.push(...checkBlock(check, images))
  }
  children.push(heading('Gap list', HeadingLevel.HEADING_1, { pageBreakBefore: true }), table(m.gaps, statusColumn(2, gapStatuses)))
  children.push(heading('Appendix A: scope inventory', HeadingLevel.HEADING_1, { pageBreakBefore: true }))
  for (const section of m.inventory) children.push(heading(section.title, HeadingLevel.HEADING_2), table(section.table))
  children.push(heading('Appendix B: agent prompts and queries used', HeadingLevel.HEADING_1, { pageBreakBefore: true }))
  if (m.prompts.length === 0) children.push(para('None recorded.', { style: 'Note' }))
  for (const prompt of m.prompts) children.push(heading(prompt.title, HeadingLevel.HEADING_2), mono(prompt.text))
  children.push(
    heading('Sign-off', HeadingLevel.HEADING_1, { pageBreakBefore: true }),
    para('I confirm that the answers in the official assessment will be checked and approved by me before submission.'),
    table({ columns: ['', ''], rows: [['Name', ''], ['Role', ''], ['Date', ''], ['Signature', '']] }),
    new Paragraph({ children: [text(NOT_A_CERTIFICATE, { bold: true })] }),
  )

  return new Document({
    creator: 'Cyber Essentials readiness mod',
    title: m.title,
    features: { updateFields: true },
    styles: {
      default: { document: { run: { size: 22, font: 'Calibri' } } },
      paragraphStyles: [
        { id: 'Monospace', name: 'Monospace', basedOn: 'Normal', run: { font: 'Consolas', size: 18 } },
        { id: 'Note', name: 'Note', basedOn: 'Normal', run: { italics: true, color: '555555' } },
        { id: 'Caption', name: 'Caption', basedOn: 'Normal', run: { italics: true, size: 18 } },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE.width, height: PAGE.height },
            margin: { top: PAGE.margin, right: PAGE.margin, bottom: PAGE.margin, left: PAGE.margin },
          },
        },
        headers: { default: new Header({ children: [para(HEADER_TEXT, { alignment: AlignmentType.RIGHT })] }) },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ children: ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES] })],
              }),
            ],
          }),
        },
        children,
      },
    ],
  })
}

/** The pack as a .docx file's bytes, base64-encoded. */
export const packBase64 = (m: PackModel, images: Readonly<Record<string, EmbeddedImage>>): Promise<string> =>
  Packer.toBase64String(buildPack(m, images))
