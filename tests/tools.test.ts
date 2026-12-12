import { expect, test } from 'claude-code/testing'

import { chooseFolder, PANE, saveAnswers, seed, typed, type Project } from './kit'

const start = { cwd: '/project', surface: 'desktop', isInteractive: true } as const
const FOLDER = 'C:\\Users\\me\\Documents\\Cyber Essentials'
const STATE = `${FOLDER}/state.json`
const PACK = 'Cyber Essentials evidence pack - Acme Ltd - 2026-12-12.docx'
const REBUILD_FAILED = 'Cyber Essentials: the evidence pack could not be updated. If it is open in Word, close it: it is written again with the next saved answer.'

const firstAnswers = {
  organisation: { name: 'Acme Ltd', legalEntities: ['Acme Ltd'], scope: 'whole' },
  certificate: { status: 'none' },
  results: [{ checkId: 'af-cloud-mfa-admins', status: 'fail', evidence: 'Two admins have no MFA.', fix: 'Register MFA.', owner: 'Sam', effort: 'S' }],
}

/** A written file by its path's ending: the engine may put the project folder in front. */
const written = (project: Project, path: string): string | undefined =>
  Object.entries(project.written ?? {}).find(([name]) => name === path || name.endsWith(`/${path}`))?.[1]

const textOf = (answer: unknown): string => {
  const value = answer as { result?: string; deny?: string }
  return value.result ?? value.deny ?? ''
}

for (const folder of ['Documents/Cyber Essentials', '~/Documents/Cyber Essentials', 'https://example.com/share', '\\\\server\\share', 'C:\\Users\\me\\..\\other']) {
  test(`set_folder refuses ${JSON.stringify(folder)} and remembers nothing`, async ($, on) => {
    const project: Project = {}
    seed(on, project)
    await $.session.start(start)
    const answer = (await chooseFolder($, folder)) as { deny?: string }
    expect(answer.deny).toBeDefined()
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: /Answers will be kept/ })).toBeUndefined()
    await ui.unmount()
  })
}

test('set_folder with a full path: the pane says where answers will be kept, and /ce-check stops asking', async ($, on) => {
  const project: Project = {}
  const clock = seed(on, project)
  await $.session.start(start)
  expect(textOf(await chooseFolder($, FOLDER))).toContain(`will live in ${FOLDER}`)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Answers will be kept/ }))?.text).toBe(`Answers will be kept in ${FOLDER}`)
  await ui.unmount()
  await $.command.run(typed('ce-check'))
  await clock.advance(1)
  await clock.settle()
  expect(project.prompts?.[0]).toContain(`1. **Where the answers live.** They live in \`${FOLDER}\``)
  expect(project.prompts?.[0]).not.toContain('Ask me which folder')
})

test('save_answers before a folder is chosen is refused', async ($, on) => {
  const project: Project = {}
  seed(on, project)
  await $.session.start(start)
  expect((await saveAnswers($, firstAnswers)) as { deny?: string }).toEqual({
    deny: 'No folder has been chosen yet. Ask the person where to keep the answers, then call set_folder.',
  })
  expect(project.written ?? {}).toEqual({})
})

test('saving answers writes state.json in the folder, updates the pane and builds the evidence pack there', async ($, on) => {
  const project: Project = {}
  seed(on, project)
  await $.session.start(start)
  await chooseFolder($, FOLDER)
  expect(textOf(await saveAnswers($, firstAnswers))).toContain(`Saved 1 result to ${STATE}`)
  const saved = JSON.parse(written(project, STATE) ?? '{}')
  expect(saved.schema).toBe(1)
  expect(saved.rulesVersion).toBe('3.3')
  expect(saved.organisation.name).toBe('Acme Ltd')
  expect(typeof saved.lastCheckedAt).toBe('string')
  expect(written(project, `${FOLDER}/${PACK}`)?.startsWith('UEsD')).toBe(true)
  expect(written(project, `${FOLDER}/ce-readiness-report.md`)).toContain('`af-cloud-mfa-admins`')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Acme Ltd' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /Not ready/ }))?.text).toMatch(/^● RED · Not ready: 1 failing/)
  expect((await ui.find({ type: 'Text', text: /^Answers and evidence pack/ }))?.text).toBe(`Answers and evidence pack: ${FOLDER}`)
  await ui.unmount()
})

test('a later save merges by checkId and keeps everything else', async ($, on) => {
  const project: Project = {}
  seed(on, project)
  await $.session.start(start)
  await chooseFolder($, FOLDER)
  await saveAnswers($, firstAnswers)
  await saveAnswers($, {
    organisation: { staffCount: 12 },
    results: [
      { checkId: 'af-cloud-mfa-admins', status: 'pass', answer: 'Yes, every admin uses MFA.' },
      { checkId: 'fw-boundary-protection', status: 'unknown' },
    ],
  })
  const saved = JSON.parse(project.state ?? '{}')
  expect(saved.organisation).toEqual({ name: 'Acme Ltd', legalEntities: ['Acme Ltd'], scope: 'whole', staffCount: 12 })
  expect(saved.certificate).toEqual({ status: 'none' })
  expect(saved.results).toHaveLength(2)
  expect(saved.results[0]).toEqual({
    checkId: 'af-cloud-mfa-admins',
    status: 'pass',
    evidence: 'Two admins have no MFA.',
    fix: 'Register MFA.',
    owner: 'Sam',
    effort: 'S',
    answer: 'Yes, every admin uses MFA.',
  })
})

test('a save holding something like a credential is refused and nothing is written', async ($, on) => {
  const project: Project = {}
  seed(on, project)
  await $.session.start(start)
  await chooseFolder($, FOLDER)
  const answer = (await saveAnswers($, { results: [{ checkId: 'uac-password-protection', status: 'pass', evidence: 'admin password: Summer2026!' }] })) as { deny?: string }
  expect(answer.deny).toContain('looks like a password')
  expect(project.written ?? {}).toEqual({})
})

test('a save the schema refuses is not written, and says what to fix', async ($, on) => {
  const project: Project = {}
  seed(on, project)
  await $.session.start(start)
  await chooseFolder($, FOLDER)
  const bad = (await saveAnswers($, { results: [{ checkId: 'af-patch-14-days', status: 'maybe' }] })) as { deny?: string }
  expect(bad.deny).toContain('Not saved. Fix these and save again')
  expect(bad.deny).toContain('status')
  const outside = (await saveAnswers($, {
    results: [{ checkId: 'af-patch-14-days', status: 'pass', attachments: [{ path: 'evidence/../../secrets.txt' }] }],
  })) as { deny?: string }
  expect(outside.deny).toContain('Not saved')
  expect(project.written ?? {}).toEqual({})
})

test('when the pack cannot be written (open in Word), the answers are still saved, a toast says so, and the next save writes it', async ($, on) => {
  const project: Project = { failWrites: /\.docx$/ }
  seed(on, project)
  await $.session.start(start)
  await chooseFolder($, FOLDER)
  await saveAnswers($, firstAnswers)
  expect(written(project, STATE)).toBeDefined()
  expect(project.toasts).toContain(REBUILD_FAILED)
  project.failWrites = undefined
  await saveAnswers($, { organisation: { staffCount: 12 } })
  expect(written(project, `${FOLDER}/${PACK}`)?.startsWith('UEsD')).toBe(true)
})

test('/ce-reset deletes the answers and forgets the folder, keeping the documents', async ($, on) => {
  const project: Project = {}
  seed(on, project)
  await $.session.start(start)
  await chooseFolder($, FOLDER)
  await saveAnswers($, firstAnswers)
  expect((await $.command.run(typed('ce-reset'))).text).toContain(`This deletes ${STATE}`)
  expect((await $.command.run(typed('ce-reset', 'confirm'))).text).toContain('was deleted')
  expect(project.removed).toHaveLength(1)
  expect(project.removed?.[0]?.endsWith(STATE)).toBe(true)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ key: 'start' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Answers will be kept/ })).toBeUndefined()
  await ui.unmount()
})
