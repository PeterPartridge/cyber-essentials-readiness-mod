import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'

import { strFromU8, unzipSync } from 'fflate'

import { packBase64 } from '../../src/export/docx.ts'
import { fitWidth, imageInfo } from '../../src/export/images.ts'
import { markdownReport } from '../../src/export/markdown.ts'
import { packModel, safeFileName } from '../../src/export/model.ts'
import { allChecks } from '../../src/rules.ts'
import { assess } from '../../src/verdict.ts'
import { ROOT, readJson } from './helpers.mjs'

const rules = readJson('rules/v3.3.json')
const state = readJson('fixtures/sample-not-ready.json')
const png = new Uint8Array(readFileSync(join(ROOT, 'fixtures/sample.png')))
const IMAGE = '.ce-readiness/evidence/fw-nsg-export.png'
const model = () =>
  packModel({
    assessment: assess(rules, state, '2026-12-12'),
    state,
    generatedOn: '2026-12-12',
    prompts: [{ title: 'entra-mfa', text: 'GET https://graph.microsoft.com/v1.0/...' }],
  })

describe('the Word evidence pack (acceptance 4a)', async () => {
  const zip = unzipSync(Buffer.from(await packBase64(model(), { [IMAGE]: { bytes: png, info: imageInfo(png) } }), 'base64'))
  const xml = strFromU8(zip['word/document.xml'])
  const all = Object.entries(zip).filter(([name]) => name.endsWith('.xml')).map(([, bytes]) => strFromU8(bytes)).join('\n')

  test('is a Word package', () => {
    for (const part of ['[Content_Types].xml', 'word/document.xml', 'word/styles.xml', '_rels/.rels']) assert.ok(zip[part], part)
  })
  test('holds every check ID of the rules', () => {
    for (const check of allChecks(rules)) assert.ok(xml.includes(check.id), check.id)
  })
  test('embeds the screenshot, byte for byte, with its caption', () => {
    const media = Object.keys(zip).filter(name => name.startsWith('word/media/'))
    assert.equal(media.length, 1)
    assert.deepEqual(zip[media[0]], png)
    assert.match(xml, /Inbound allow rules on 10 December 2026/)
  })
  test('has the layout: cover, contents, auto-fails, controls, gap list, appendices, sign-off', () => {
    const order = ['Cyber Essentials evidence pack', 'Example Widgets Ltd', 'w:val="Table of Contents"', 'Auto-fails summary', 'Firewalls', 'Malware protection', 'Gap list', 'Appendix A: scope inventory', 'Appendix B: agent prompts and queries used', 'Sign-off', 'Preparation aid only. Not a certificate.']
    let at = 0
    for (const part of order) {
      const found = xml.indexOf(part, at)
      assert.ok(found >= at, `${part} after position ${at}`)
      at = found
    }
  })
  test('is A4, 11 pt, with real headings, page numbers and the confidentiality header', () => {
    assert.match(xml, /<w:pgSz w:w="11906" w:h="16838"/)
    assert.match(strFromU8(zip['word/styles.xml']), /<w:sz w:val="22"\/>/)
    assert.match(xml, /<w:pStyle w:val="Heading1"\/>/)
    assert.match(xml, /<w:pStyle w:val="Heading2"\/>/)
    assert.match(all, /PAGE/)
    assert.match(all, /NUMPAGES/)
    assert.match(all, /Confidential: security evidence/)
  })
  test('colours status text and keeps it as words', () => {
    assert.match(xml, /<w:color w:val="B42318"\/>[\s\S]{0,200}FAIL/)
    assert.match(xml, /UNKNOWN/)
  })
  test('escapes values from the state file', async () => {
    const hostile = structuredClone(state)
    hostile.organisation.name = '<w:t>evil</w:t> & "quotes"'
    const m = packModel({ assessment: assess(rules, hostile, '2026-12-12'), state: hostile, generatedOn: '2026-12-12' })
    const out = strFromU8(unzipSync(Buffer.from(await packBase64(m, {}), 'base64'))['word/document.xml'])
    assert.ok(out.includes('&lt;w:t&gt;evil&lt;/w:t&gt; &amp;'))
  })
})

describe('the Markdown report', () => {
  const report = markdownReport(model())
  test('holds every check ID and the sign-off note', () => {
    for (const check of allChecks(rules)) assert.ok(report.includes(`\`${check.id}\``), check.id)
    assert.match(report, /Preparation aid only\. Not a certificate\. Answers must be confirmed in the official assessment\./)
  })
  test('lists the gaps, auto-fails first', () => {
    const gaps = report.slice(report.indexOf('## Gap list'))
    assert.ok(gaps.indexOf('af-unsupported-software') < gaps.indexOf('uac-separate-admin-accounts'))
  })
  test('a query holding backticks cannot break out of its block', () => {
    const m = model()
    m.prompts = [{ title: 'x', text: '```\n# injected heading' }]
    assert.match(markdownReport(m), /````text\n```\n# injected heading\n````/)
  })
})

test('image sizes are read from PNG, GIF, BMP and JPEG headers and fit the page', () => {
  assert.deepEqual(imageInfo(png), { type: 'png', width: 480, height: 240 })
  assert.deepEqual(imageInfo(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 10, 0, 20, 0])), { type: 'gif', width: 10, height: 20 })
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 50, 0, 100, 3, 0, 0, 0])
  assert.deepEqual(imageInfo(jpeg), { type: 'jpg', width: 100, height: 50 })
  assert.equal(imageInfo(new Uint8Array([1, 2, 3])), undefined)
  assert.deepEqual(fitWidth({ type: 'png', width: 1280, height: 720 }, 640), { width: 640, height: 360 })
  assert.deepEqual(fitWidth({ type: 'png', width: 100, height: 50 }, 640), { width: 100, height: 50 })
})

test('file names are safe on every system', () => {
  assert.equal(safeFileName('Acme/Ltd: "R&D" <UK>'), 'Acme Ltd R&D UK')
  assert.equal(safeFileName('///'), 'organisation')
})
