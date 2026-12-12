// Keeps the snapshot in step with .ce-readiness/state.json. There is no
// file-watch API for mods, so a cheap stat runs every POLL_MS and the file is
// only read again when its size or modification time changed.

import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Snapshot } from '../types'
import { loadRules, snapshotOf, stateSignature, type RulesLoad } from './load'

export const POLL_MS = 2000

// Change a shape tag when that value's fields change: it declines what an
// earlier version stored, which outlives a reload.
export const snapshot = atom({ plugin: 'cyber-essentials-readiness-mod', key: 'snapshot' } as const, { kind: 'loading' } as Snapshot, {
  shape: 'snapshot-1',
})
export const expanded = atom({ plugin: 'cyber-essentials-readiness-mod', key: 'expanded' } as const, null as string | null)

// Module variables start over on a reload, so the first poll after one reads afresh.
let rules: RulesLoad | undefined
let signature: string | undefined

/** Reads the state file again and redraws whatever reads the snapshot. */
export async function refresh($: EngineInterface): Promise<Snapshot> {
  rules ??= await loadRules($)
  const next = await snapshotOf($, rules)
  await update($, snapshot, () => next)
  return next
}

/** Refreshes only when the state file changed since the last look. */
export async function poll($: EngineInterface): Promise<void> {
  const now = await stateSignature($)
  if (now === signature) return
  signature = now
  await refresh($)
}

/** Starts watching: one look now, then one every POLL_MS. */
export async function watch($: EngineInterface): Promise<void> {
  await poll($)
  $.clock.every(POLL_MS, () => void poll($))
}

export async function toggleControl($: EngineInterface, id: string): Promise<void> {
  await update($, expanded, open => (open === id ? null : id))
}

/** What the pane draws from. Reading here subscribes the pane to both values. */
export async function panelState($: EngineInterface): Promise<{ snapshot: Snapshot; expanded: string | null }> {
  return { snapshot: await read($, snapshot), expanded: await read($, expanded) }
}
