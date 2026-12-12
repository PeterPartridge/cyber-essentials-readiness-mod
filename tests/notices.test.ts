import { expect, test } from 'claude-code/testing'

import { fixture, seed, type Project } from './kit'

const start = { cwd: '/project', surface: 'desktop', isInteractive: true } as const

const drop = async (project: Project, clock: ReturnType<typeof seed>, state: string, mtimeMs: number) => {
  project.state = state
  project.mtimeMs = mtimeMs
  await clock.advance(2000)
  await clock.settle()
}

test('no state file: no status line and no toast', async ($, on) => {
  const project: Project = {}
  seed(on, project)
  await $.session.start(start)
  expect(project.status).toBeUndefined()
  expect(project.toasts ?? []).toEqual([])
})

test('dropping the not-ready sample in sets the status line and fires one auto-fail toast', async ($, on) => {
  const project: Project = {}
  const clock = seed(on, project)
  await $.session.start(start)
  await drop(project, clock, fixture('sample-not-ready.json'), 1)
  expect(project.status).toBe('CE v3.3 · 2 auto-fails · 26 gaps · renews in 84 days')
  expect(project.toasts).toHaveLength(1)
  expect(project.toasts?.[0]).toContain('Cloud MFA, Unsupported software now fail')
})

test('a project that already fails at session start does not toast', async ($, on) => {
  const project: Project = { state: fixture('sample-not-ready.json') }
  seed(on, project)
  await $.session.start(start)
  expect(project.status).toContain('2 auto-fails')
  expect(project.toasts ?? []).toEqual([])
})

test('an auto-fail turning from PASS to FAIL toasts once, and the next poll does not repeat it', async ($, on) => {
  const project: Project = { state: fixture('all-pass.json') }
  const clock = seed(on, project)
  await $.session.start(start)
  const state = JSON.parse(fixture('all-pass.json'))
  state.results.find((result: { checkId: string }) => result.checkId === 'af-patch-14-days').status = 'fail'
  await drop(project, clock, JSON.stringify(state), 2)
  await clock.advance(2000)
  await clock.settle()
  expect(project.toasts).toHaveLength(1)
  expect(project.toasts?.[0]).toContain('14-day patching now fails')
})

test('renewal 30 days away toasts once across polls and file changes', async ($, on) => {
  const state = JSON.parse(fixture('all-pass.json'))
  state.certificate.expiresOn = '2027-01-05'
  const project: Project = { state: JSON.stringify(state) }
  const clock = seed(on, project)
  await $.session.start(start)
  state.lastCheckedAt = '2026-12-12T10:00:00Z'
  await drop(project, clock, JSON.stringify(state), 3)
  expect(project.toasts).toEqual(['Cyber Essentials certificate renews on 5 Jan 2027: 24 days left.'])
})

test('the status line clears when the state file is removed', async ($, on) => {
  const project: Project = { state: fixture('all-pass.json') }
  const clock = seed(on, project)
  await $.session.start(start)
  expect(project.status).toBe('CE v3.3 · ready · renews in 200 days')
  project.state = undefined
  await clock.advance(2000)
  await clock.settle()
  expect(project.status).toBeUndefined()
})
