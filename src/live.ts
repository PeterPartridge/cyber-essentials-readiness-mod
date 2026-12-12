// Keeps the snapshot in step with state.json in the readiness folder, and the
// evidence pack in step with the answers. There is no file-watch API for mods,
// so a cheap stat runs every POLL_MS and the file is only read again, and the
// documents only written again, when its size or modification time changed.

import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { AutoFailRuleId, Snapshot, Status } from '../types'
import { loadRules, snapshotOf, stateSignature, type RulesLoad } from './load'
import { writeDocuments } from './pack'
import { autoFailsOf, autoFailToast, renewalKey, renewalThreshold, renewalToast, statusFor } from './notices'

export const POLL_MS = 2000

// Change a shape tag when that value's fields change: it declines what an
// earlier version stored, which outlives a reload.
export const snapshot = atom({ plugin: 'cyber-essentials-readiness-mod', key: 'snapshot' } as const, { kind: 'loading' } as Snapshot, {
  shape: 'snapshot-2',
})
export const autoFailSeen = atom(
  { plugin: 'cyber-essentials-readiness-mod', key: 'autoFailSeen' } as const,
  null as Partial<Record<AutoFailRuleId, Status>> | null,
  { shape: 'auto-fail-seen-1' },
)
export const expanded = atom({ plugin: 'cyber-essentials-readiness-mod', key: 'expanded' } as const, null as string | null)

// Module variables start over on a reload, so the first poll after one reads afresh.
let rules: RulesLoad | undefined
let signature: string | undefined

/** The mod's rules, read once per load. */
export async function currentRules($: EngineInterface): Promise<RulesLoad> {
  rules ??= await loadRules($)
  return rules
}

/** Reads the state file again and redraws whatever reads the snapshot. */
export async function refresh($: EngineInterface): Promise<Snapshot> {
  const next = await snapshotOf($, await currentRules($))
  await update($, snapshot, () => next)
  await notify($, next)
  return next
}

/** The status line, and the toasts a change calls for. */
export async function notify($: EngineInterface, next: Snapshot): Promise<void> {
  $.ui.status(statusFor(next))
  const before = await read($, autoFailSeen)
  const toast = autoFailToast(before, next)
  if (toast !== undefined) $.ui.toast(toast)
  await update($, autoFailSeen, () => autoFailsOf(next))
  if (next.kind !== 'ok') return
  const threshold = renewalThreshold(next.assessment)
  if (threshold === undefined) return
  const key = renewalKey(next.assessment, threshold)
  if ((await $.store.get(key)) !== undefined) return
  await $.store.set(key, true)
  $.ui.toast(renewalToast(next.assessment))
}

/** Refreshes only when the state file changed since the last look, and rebuilds the documents. */
export async function poll($: EngineInterface): Promise<void> {
  const now = await stateSignature($)
  if (now === signature) return
  signature = now
  await rebuild($, await refresh($), now)
}

export const REBUILD_FAILED =
  'Cyber Essentials: the evidence pack could not be updated. If it is open in Word, close it: it is written again with the next saved answer.'

/**
 * Writes the evidence pack and report again when the answers changed since
 * they were last written (remembered per folder, so a new session does not
 * rewrite them for nothing). A failed write is tried again on the next change.
 */
export async function rebuild($: EngineInterface, next: Snapshot, stateSignature: string): Promise<void> {
  if (next.kind !== 'ok') return
  const key = `built:${next.folder}`
  if ((await $.store.get(key)) === stateSignature) return
  try {
    await writeDocuments($, next.folder, next.assessment, true)
    await $.store.set(key, stateSignature)
  } catch {
    $.ui.toast(REBUILD_FAILED)
  }
}

/** Looks again now, rather than at the next poll: after the answers were saved. */
export async function pollNow($: EngineInterface): Promise<void> {
  signature = undefined
  await poll($)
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
