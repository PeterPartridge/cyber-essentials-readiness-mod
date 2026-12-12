// Reads the rules and the state file through the engine, and turns them into
// the snapshot the panel, the status line and the toasts are drawn from.
// Everything read here is data: it is parsed and validated, never run.

import type { EngineInterface } from 'claude-code'

import type { Rules, Snapshot } from '../types'
import { isoDay } from './format'
import { checkRules, newestRulesFile } from './rules'
import { parseState, STATE_PATH, type Loaded } from './state'
import type { Schema } from './validate'
import { assess } from './verdict'

type Engine = EngineInterface

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export type RulesLoad = { rules: Rules; stateSchema: Schema } | { errors: string[] }

/** The newest rules file shipped in rules/, checked, with the state schema. */
export async function loadRules($: Engine): Promise<RulesLoad> {
  const root = $.plugin.root
  try {
    const names = (await $.fs.list(`${root}/rules`)).filter(entry => entry.kind === 'file').map(entry => entry.name)
    const name = newestRulesFile(names)
    if (name === undefined) return { errors: ['No rules file was found in the mod\'s rules/ folder.'] }
    const rules: unknown = JSON.parse(await $.fs.read(`${root}/rules/${name}`))
    const rulesSchema = JSON.parse(await $.fs.read(`${root}/schema/rules.schema.json`)) as Schema
    const faults = checkRules(rules, rulesSchema, name)
    if (faults.length > 0) return { errors: faults.map(fault => `rules/${name}: ${fault}`) }
    const stateSchema = JSON.parse(await $.fs.read(`${root}/schema/state.schema.json`)) as Schema
    return { rules: rules as Rules, stateSchema }
  } catch (error) {
    return { errors: [`The mod's rules could not be read: ${message(error)}`] }
  }
}

/** The state file as parsed and validated; never throws. */
export async function loadState($: Engine, schema: Schema): Promise<Loaded> {
  try {
    if (!(await $.fs.exists(STATE_PATH))) return { kind: 'missing' }
    return parseState(await $.fs.read(STATE_PATH), schema)
  } catch (error) {
    return { kind: 'invalid', errors: [`${STATE_PATH} could not be read: ${message(error)}`] }
  }
}

/** A cheap fingerprint of the state file, to tell when it changed. */
export async function stateSignature($: Engine): Promise<string> {
  try {
    const stat = await $.fs.stat(STATE_PATH)
    return `${stat.mtimeMs}:${stat.size}`
  } catch {
    return 'missing'
  }
}

export async function snapshotOf($: Engine, rules: RulesLoad): Promise<Snapshot> {
  if ('errors' in rules) return { kind: 'no-rules', errors: rules.errors }
  const loaded = await loadState($, rules.stateSchema)
  if (loaded.kind !== 'ok') return loaded
  return { kind: 'ok', assessment: assess(rules.rules, loaded.state, isoDay(await $.clock.now())) }
}
