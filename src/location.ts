// Where the readiness answers live. The person chooses a folder at the start
// of the check; the mod remembers it, per project, in its own store inside
// Claude's settings folder. Everything the check writes goes in that folder:
// state.json, evidence/, prompts/, the evidence pack and the report.
//
// A project from before 0.2 keeps its answers in .ce-readiness/ in the project
// folder; that folder is still read when no other has been chosen.

import type { EngineInterface } from 'claude-code'

type Engine = EngineInterface

export const LEGACY_FOLDER = '.ce-readiness'
export const STATE_FILE = 'state.json'
export const EVIDENCE = 'evidence'
export const PROMPTS = 'prompts'
export const REPORT_FILE = 'ce-readiness-report.md'

export type Location = { folder: string; isLegacy: boolean }

/** A path inside the readiness folder. Works with either kind of slash on Windows. */
export const inFolder = (folder: string, ...parts: string[]): string =>
  [folder.replace(/[\\/]+$/, ''), ...parts].join('/')

/**
 * Why a folder the person named can't be used, or undefined when it can. It
 * must be a full path, so it means the same in every session: a drive path
 * (C:\…), a Unix path (/…), never ~, a network share or a link.
 */
export const folderProblem = (folder: unknown): string | undefined => {
  if (typeof folder !== 'string' || folder.trim() === '') return 'Give the folder as a full path.'
  const value = folder.trim()
  if (value.length > 400) return 'That path is too long.'
  if (/[\u0000-\u001f]/.test(value)) return 'That path has control characters in it.'
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return 'Give a folder on this computer, not a link.'
  if (/^(\\\\|\/\/)/.test(value)) return 'Give a folder on this computer, not a network share.'
  if (value.startsWith('~')) return 'Give the full path: ~ is not expanded.'
  if (!/^([a-z]:[\\/]|\/)/i.test(value)) return 'Give the full path, starting from the drive (C:\\…) or from /.'
  if (value.split(/[\\/]/).some(part => part === '..')) return 'The path may not contain "..".'
  return undefined
}

/** The store key for a project's chosen folder. */
export const folderKey = (projectRoot: string): string => `folder:${projectRoot}`

/** The folder this project's answers live in, or undefined when none has been chosen yet. */
export async function locate($: Engine): Promise<Location | undefined> {
  const chosen = await $.store.get(folderKey(await $.session.root()))
  if (typeof chosen === 'string' && folderProblem(chosen) === undefined) return { folder: chosen, isLegacy: false }
  if (await $.fs.exists(inFolder(LEGACY_FOLDER, STATE_FILE))) return { folder: LEGACY_FOLDER, isLegacy: true }
  return undefined
}

/** Remembers the folder for this project. */
export async function chooseFolder($: Engine, folder: string): Promise<void> {
  await $.store.set(folderKey(await $.session.root()), folder.trim())
}

/** Forgets the folder for this project. */
export async function forgetFolder($: Engine): Promise<void> {
  await $.store.delete(folderKey(await $.session.root()))
}
