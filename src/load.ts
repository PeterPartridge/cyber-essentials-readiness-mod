// Reads the rules and the state file through the engine, and turns them into
// the snapshot the panel, the status line and the toasts are drawn from.
// Everything read here is data: it is parsed and validated, never run.

import type { EngineInterface } from 'claude-code'

import type { PlusRules, Rules, Snapshot } from '../types'
import { isoDay } from './format'
import { checkPlus, checkRules, newestRulesFile, plusFileFor, withPlus } from './rules'
import { inFolder, locate, STATE_FILE, type Location } from './location'
import { parseState, type Loaded } from './state'
import type { Schema } from './validate'
import { assess } from './verdict'

type Engine = EngineInterface

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export type RulesLoad = { rules: Rules; stateSchema: Schema; plus?: PlusRules; plusErrors?: string[] } | { errors: string[] }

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
    return { rules: rules as Rules, stateSchema, ...(await loadPlus($, rules as Rules, names)) }
  } catch (error) {
    return { errors: [`The mod's rules could not be read: ${message(error)}`] }
  }
}

/** The Cyber Essentials Plus overlay for these rules, if the mod ships one. */
export async function loadPlus($: Engine, rules: Rules, names: readonly string[]): Promise<{ plus?: PlusRules; plusErrors?: string[] }> {
  const name = plusFileFor(rules.version)
  if (!names.includes(name)) return {}
  try {
    const plus: unknown = JSON.parse(await $.fs.read(`${$.plugin.root}/rules/${name}`))
    const schema = JSON.parse(await $.fs.read(`${$.plugin.root}/schema/plus.schema.json`)) as Schema
    const faults = checkPlus(plus, schema, rules)
    return faults.length > 0 ? { plusErrors: faults.map(fault => `rules/${name}: ${fault}`) } : { plus: plus as PlusRules }
  } catch (error) {
    return { plusErrors: [`rules/${name} could not be read: ${message(error)}`] }
  }
}

/** The state file as parsed and validated; never throws. */
export async function loadState($: Engine, schema: Schema, location: Location): Promise<Loaded> {
  const path = inFolder(location.folder, STATE_FILE)
  try {
    if (!(await $.fs.exists(path))) return { kind: 'missing' }
    return parseState(await $.fs.read(path), schema)
  } catch (error) {
    return { kind: 'invalid', errors: [`${path} could not be read: ${message(error)}`] }
  }
}

/** A cheap fingerprint of where the answers are and of the state file, to tell when either changed. */
export async function stateSignature($: Engine): Promise<string> {
  const location = await locate($)
  if (!location) return 'no-folder'
  try {
    const stat = await $.fs.stat(inFolder(location.folder, STATE_FILE))
    return `${location.folder}:${stat.mtimeMs}:${stat.size}`
  } catch {
    return `${location.folder}:missing`
  }
}

export async function snapshotOf($: Engine, rules: RulesLoad): Promise<Snapshot> {
  if ('errors' in rules) return { kind: 'no-rules', errors: rules.errors }
  const location = await locate($)
  if (!location) return { kind: 'missing' }
  const loaded = await loadState($, rules.stateSchema, location)
  if (loaded.kind === 'missing') return { kind: 'missing', folder: location.folder }
  if (loaded.kind === 'invalid') return { ...loaded, folder: location.folder }
  const wantsPlus = loaded.state.organisation?.target === 'ce-plus'
  const assessment = assess(wantsPlus && rules.plus ? withPlus(rules.rules, rules.plus) : rules.rules, loaded.state, isoDay(await $.clock.now()))
  if (wantsPlus && !rules.plus) {
    assessment.warnings.push(
      rules.plusErrors?.length
        ? `The Cyber Essentials Plus checks could not be loaded: ${rules.plusErrors.join('; ')}`
        : `This mod has no Cyber Essentials Plus checks for v${rules.rules.version} yet, so only the Cyber Essentials checks are shown.`,
    )
  }
  return { kind: 'ok', assessment, folder: location.folder }
}
