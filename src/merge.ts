// Folds what Claude saves into the answers so far. Claude sends only what
// changed: organisation, certificate and inventory merge field by field, and
// results merge by checkId, so one answer can be saved at a time.

import type { State } from '../types'
import { SECRET_PATTERNS } from './advisories'

/** The parts of the state Claude may save; the rest the mod sets. */
export const SAVEABLE = ['organisation', 'certificate', 'inventory', 'results'] as const

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The names of credentials the update seems to hold, from the same patterns the panel warns about. */
export const secretsIn = (update: unknown): string[] => {
  const text = JSON.stringify(update) ?? ''
  return SECRET_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ name }) => name)
}

/**
 * The state after an update: objects merged field by field, results by
 * checkId (a result's fields merged too), with schema, rulesVersion and
 * lastCheckedAt set here. Neither input is changed.
 */
export const mergeState = (current: State | undefined, update: Record<string, unknown>, rulesVersion: string, now: string): State => {
  const merged: Record<string, unknown> = { ...(current ?? {}) }
  for (const key of ['organisation', 'certificate', 'inventory'] as const) {
    const value = update[key]
    if (value === undefined) continue
    merged[key] = isObject(value) && isObject(merged[key]) ? { ...(merged[key] as object), ...value } : value
  }
  if (update.results !== undefined) {
    const results = [...(current?.results ?? [])] as Record<string, unknown>[]
    for (const result of Array.isArray(update.results) ? update.results : [update.results]) {
      const at = isObject(result) ? results.findIndex(existing => existing.checkId === result.checkId) : -1
      if (at >= 0) results[at] = { ...results[at], ...(result as object) }
      else results.push(result as Record<string, unknown>)
    }
    merged.results = results
  }
  return { ...merged, schema: 1, rulesVersion: current?.rulesVersion ?? rulesVersion, lastCheckedAt: now } as State
}
