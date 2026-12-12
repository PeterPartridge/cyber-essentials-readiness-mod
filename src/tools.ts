// The two tools the mod gives Claude for the readiness interview: one to set
// the folder the answers live in, one to save answers there. Saving goes
// through the mod so every write is checked against the schema and for
// secrets, and the panel and evidence pack update straight after.

import type { EngineInterface } from 'claude-code'

import type { State } from '../types'
import { isoDay } from './format'
import { currentRules, pollNow } from './live'
import { chooseFolder, folderProblem, inFolder, locate, STATE_FILE } from './location'
import { mergeState, SAVEABLE, secretsIn } from './merge'
import { parseState } from './state'

type Engine = EngineInterface
type ToolAnswer = { result: string; content: { type: 'text'; text: string }[] } | { deny: string }

const answer = (text: string): ToolAnswer => ({ result: text, content: [{ type: 'text', text }] })

export const SET_FOLDER_TOOL = 'mcp__cyber-essentials-readiness-mod__set_folder'
export const SAVE_ANSWERS_TOOL = 'mcp__cyber-essentials-readiness-mod__save_answers'

export async function registerTools($: Engine): Promise<void> {
  await $.tool.register({
    name: 'set_folder',
    title: 'Cyber Essentials: set answers folder',
    description:
      'Sets the folder on this computer where the Cyber Essentials readiness answers, evidence and evidence pack live. ' +
      'Call it once the person has said which folder to use, with the full path they gave. Never choose a folder for them.',
    inputSchema: {
      type: 'object',
      properties: { folder: { type: 'string', description: 'Full path of the folder, for example C:\\Users\\name\\Documents\\Cyber Essentials' } },
      required: ['folder'],
      additionalProperties: false,
    },
    isDeferred: false,
  })
  await $.tool.register({
    name: 'save_answers',
    title: 'Cyber Essentials: save answers',
    description:
      'Saves Cyber Essentials readiness answers to the chosen folder, after each answer or small group of answers. ' +
      'Send only what changed: organisation, certificate and inventory merge field by field; results merge by checkId. ' +
      'The mod checks the result against its schema, refuses anything that looks like a password, key or token, ' +
      'and rebuilds the evidence pack. Do not write the state file yourself.',
    inputSchema: {
      type: 'object',
      properties: {
        organisation: { type: 'object', description: 'name, staffCount, legalEntities[], scope (whole|partial), scopeJustification, target (ce|ce-plus)' },
        certificate: { type: 'object', description: 'status (none|active|expired), expiresOn (YYYY-MM-DD)' },
        inventory: { type: 'object', description: 'devices[], cloudServices[], networkDevices[], software[]; each list replaces the saved one' },
        results: {
          type: 'array',
          description: 'One entry per check: checkId, status (pass|fail|unknown), evidence, source {kind, detail, query, at}, answer, attachments [{path: "evidence/<file>", caption}], verifiedBy, fix, owner, effort (S|M|L)',
          items: { type: 'object' },
        },
      },
      additionalProperties: false,
    },
    isDeferred: false,
  })
}

export async function runSetFolder($: Engine, folder: unknown): Promise<ToolAnswer> {
  const problem = folderProblem(folder)
  if (problem) return { deny: `${problem} Ask the person for the full path of the folder.` }
  const chosen = (folder as string).trim()
  await chooseFolder($, chosen)
  await pollNow($)
  const hasAnswers = await $.fs.exists(inFolder(chosen, STATE_FILE))
  return answer(
    hasAnswers
      ? `The readiness answers live in ${chosen}. Answers saved there before were found: carry on from them.`
      : `The readiness answers will live in ${chosen}. Save them with save_answers as you go; the evidence pack is written there each time.`,
  )
}

export async function runSaveAnswers($: Engine, input: Record<string, unknown>): Promise<ToolAnswer> {
  const location = await locate($)
  if (!location) return { deny: 'No folder has been chosen yet. Ask the person where to keep the answers, then call set_folder.' }
  const update = Object.fromEntries(Object.entries(input).filter(([key, value]) => (SAVEABLE as readonly string[]).includes(key) && value !== undefined))
  if (Object.keys(update).length === 0) return { deny: `Nothing to save: send at least one of ${SAVEABLE.join(', ')}.` }
  const secrets = secretsIn(update)
  if (secrets.length > 0) return { deny: `Not saved: this looks like ${secrets.join(' and ')}. Leave credentials out and save again.` }

  const rules = await currentRules($)
  if (!('rules' in rules)) return { deny: `The mod's rules could not be read: ${rules.errors.join('; ')}` }
  const path = inFolder(location.folder, STATE_FILE)
  let current: State | undefined
  if (await $.fs.exists(path)) {
    try {
      current = JSON.parse(await $.fs.read(path)) as State
    } catch {
      return { deny: `${path} is not valid JSON, so nothing was saved over it. Tell the person, so they can fix or remove it.` }
    }
  }
  const merged = mergeState(current, update, rules.rules.version, new Date(await $.clock.now()).toISOString())
  const text = `${JSON.stringify(merged, null, 2)}\n`
  const checked = parseState(text, rules.stateSchema)
  if (checked.kind !== 'ok') return { deny: `Not saved. Fix these and save again:\n${checked.kind === 'invalid' ? checked.errors.join('\n') : 'unknown problem'}` }
  await $.fs.write(path, text)
  await pollNow($)
  const saved = Array.isArray(update.results) ? update.results.length : 0
  return answer(
    `Saved${saved > 0 ? ` ${saved} result${saved === 1 ? '' : 's'}` : ''} to ${path} on ${isoDay(await $.clock.now())}. ` +
      'The panel and the evidence pack are updated.',
  )
}
