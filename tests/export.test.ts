import { expect, test } from 'claude-code/testing'

import { fixture, SAMPLE_PNG_BASE64, seed, typed, type Project } from './kit'

const start = { cwd: '/project', surface: 'desktop', isInteractive: true } as const
const IMAGE = '.ce-readiness/evidence/fw-nsg-export.png'
const PACK = 'Cyber Essentials evidence pack - Example Widgets Ltd - 2026-12-12.docx'

const writtenTo = (project: Project, tail: string) => Object.entries(project.written ?? {}).find(([path]) => path.endsWith(tail))?.[1]

test('/ce-export writes the Word pack with the screenshot, the Markdown report and a state copy', async ($, on) => {
  const project: Project = { state: fixture('sample-not-ready.json'), binary: { [IMAGE]: SAMPLE_PNG_BASE64 } }
  seed(on, project)
  await $.session.start(start)
  const text = (await $.command.run(typed('ce-export'))).text ?? ''
  expect(text).toContain(`${PACK} (1 screenshot embedded)`)
  expect(writtenTo(project, PACK)?.startsWith('UEsD')).toBe(true)
  // The PNG's bytes appear, deflated or stored, inside the package: its size alone shows the image went in.
  expect((writtenTo(project, PACK)?.length ?? 0) > SAMPLE_PNG_BASE64.length).toBe(true)
  expect(writtenTo(project, 'ce-readiness-report.md')).toContain('`af-cloud-mfa-admins`')
  expect(writtenTo(project, 'ce-readiness-state-2026-12-12.json')).toBe(project.state)
  expect(text).toContain('Keep them out of git')
})

test('/ce-export md skips the Word file', async ($, on) => {
  const project: Project = { state: fixture('sample-not-ready.json'), binary: { [IMAGE]: SAMPLE_PNG_BASE64 } }
  seed(on, project)
  await $.session.start(start)
  await $.command.run(typed('ce-export', 'md'))
  expect(Object.keys(project.written ?? {}).some(path => path.endsWith('.docx'))).toBe(false)
  expect(writtenTo(project, 'ce-readiness-report.md')).toBeDefined()
})

test('an attachment that links outside the evidence folder is left out, and says why', async ($, on) => {
  const project: Project = {
    state: fixture('sample-not-ready.json'),
    binary: { [IMAGE]: SAMPLE_PNG_BASE64 },
    links: { [IMAGE]: '/home/someone/.ssh/id_rsa' },
  }
  seed(on, project)
  await $.session.start(start)
  const text = (await $.command.run(typed('ce-export'))).text ?? ''
  expect(text).toContain('(0 screenshots embedded)')
  expect(text).toContain(`${IMAGE}: left out: not a file inside .ce-readiness/evidence/`)
})

test('a missing screenshot is listed, not fatal', async ($, on) => {
  const project: Project = { state: fixture('sample-not-ready.json') }
  seed(on, project)
  await $.session.start(start)
  const text = (await $.command.run(typed('ce-export'))).text ?? ''
  expect(text).toContain(`${IMAGE}: left out: file not found`)
  expect(writtenTo(project, PACK)).toBeDefined()
})

test('/ce-export with no state points to /ce-check and writes nothing', async ($, on) => {
  const project: Project = {}
  seed(on, project)
  await $.session.start(start)
  expect((await $.command.run(typed('ce-export'))).text).toContain('/ce-check')
  expect(project.written ?? {}).toEqual({})
})
