// Stands in for the engine beneath the mod in its own tests: a project
// folder holding (or not) .ce-readiness/state.json, the mod's files, a clock.
import type { On } from 'claude-code'
import { mock, type MockClock } from 'claude-code/testing'

import { FILES, SAMPLE_PNG_BASE64 } from './data.gen'

export { SAMPLE_PNG_BASE64 }

export const TODAY_MS = Date.parse('2026-12-12T09:00:00Z')
export const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

export const PANE = {
  plugin: 'cyber-essentials-readiness-mod',
  component: 'Pane',
  requestId: 'ce-readiness',
  props: {
    title: 'Cyber Essentials',
    isFocused: false,
    bodyColumns: 36,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

export type Project = {
  state?: string
  mtimeMs?: number
  /** Filled in by the stubs: every toast shown, and the status line as last set. */
  toasts?: string[]
  status?: string | undefined
  /** Other project files, by path relative to the project (".gitignore"). */
  files?: Record<string, string>
  /** Filled in by the stubs: prompts submitted, commands run beneath the mod, files removed and written. */
  prompts?: string[]
  ran?: { command: string; args: string }[]
  removed?: string[]
  written?: Record<string, string>
  /** Commands the engine lists, beside the mod's own (a skill's name, say). */
  commands?: string[]
  /** Binary project files as base64, by path relative to the project. */
  binary?: Record<string, string>
  /** Where a path really leads once links resolve, when not where it says. */
  links?: Record<string, string>
}

export const PROJECT_ROOT = '/project'

const isState = (path: string): boolean => path === '.ce-readiness/state.json' || path.endsWith('/.ce-readiness/state.json')
const projectFile = (project: Project, path: string): string | undefined =>
  Object.entries(project.files ?? {}).find(([name]) => path === name || path.endsWith(`/${name}`))?.[1]

/** The mod's own file for an absolute path under its root, by its tail. */
const modFile = (path: string): string | undefined =>
  Object.keys(FILES).find(name => path.endsWith(`/${name}`)) ?? undefined

export const fixture = (name: string): string => FILES[`fixtures/${name}`]!

/** Answers the engine calls the mod makes; the clock it hands back advances time. */
export function seed(on: On, project: Project): MockClock {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', (_, e) => {
    ;(project.toasts ??= []).push(e.text)
    return { value: undefined }
  })
  on('ui.status', (_, e) => {
    project.status = e.text
    return { value: undefined }
  })
  mock.store(on)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('fs.list', (_, e) => ({
    value: Object.keys(FILES)
      .filter(name => e.path.endsWith(`/${name.split('/')[0]}`) && name.split('/').length === 2)
      .map(name => ({ name: name.split('/')[1]!, kind: 'file', size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('fs.exists', (_, e) => ({
    value: isState(e.path) ? project.state !== undefined : projectFile(project, e.path) !== undefined || modFile(e.path) !== undefined,
  }))
  on('fs.remove', (_, e) => {
    ;(project.removed ??= []).push(e.path)
    if (isState(e.path)) project.state = undefined
    return { value: undefined }
  })
  on('fs.write', (_, e) => {
    ;(project.written ??= {})[e.path] = e.base64 ?? e.text
    return { value: undefined }
  })
  on('prompt.submit', (_, e) => {
    ;(project.prompts ??= []).push(e.text)
    return { text: e.text }
  })
  on('command.list', () => ({
    value: (project.commands ?? []).map(name => ({ name, source: 'plugin', description: '' })),
  }))
  on('command.run', (_, e) => {
    ;(project.ran ??= []).push({ command: e.command, args: e.args })
    return {}
  })
  on('fs.stat', (_, e) => {
    const relative = Object.keys({ ...project.binary, '.ce-readiness/evidence': '' }).find(name => e.path === name || e.path.endsWith(`/${name}`))
    if (relative !== undefined) {
      const isDir = relative === '.ce-readiness/evidence'
      const size = isDir ? 0 : atob(project.binary![relative]!).length
      return { value: { kind: isDir ? 'dir' : 'file', size, mtimeMs: 1, isLink: false, realPath: project.links?.[relative] ?? `${PROJECT_ROOT}/${relative}` } }
    }
    if (isState(e.path) && project.state !== undefined) {
      return { value: { kind: 'file', size: project.state.length, mtimeMs: project.mtimeMs ?? 1, isLink: false } }
    }
    throw Object.assign(new Error(`ENOENT: ${e.path}`), { code: 'ENOENT' })
  })
  on('fs.read', (_, e) => {
    const binary = Object.entries(project.binary ?? {}).find(([name]) => e.path === name || e.path.endsWith(`/${name}`))?.[1]
    if (binary !== undefined && e.as === 'bytes') return { value: { base64: binary } }
    if (isState(e.path) && project.state !== undefined) return { value: project.state }
    const own = projectFile(project, e.path)
    if (own !== undefined) return { value: own }
    const name = modFile(e.path)
    if (name) return { value: FILES[name]! }
    throw Object.assign(new Error(`ENOENT: ${e.path}`), { code: 'ENOENT' })
  })
  return mock.clock(on, { now: TODAY_MS })
}

/** Runs one of the mod's commands as the person typing it at the prompt would. */
export const typed = (command: string, args = '') => ({
  command,
  args,
  origin: { kind: 'composer' } as const,
  presentation: { isFullscreen: false, columns: 80 },
})
