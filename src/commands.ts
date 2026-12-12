// The slash commands. Each answers in the chat; the ones that change or
// delete files ask for confirmation there first.

import type { EngineInterface } from 'claude-code'

import type { Assessment, Snapshot } from '../types'
import { advisoriesText } from './advisories'
import { isoDay } from './format'
import { currentRules, refresh } from './live'
import { buildPrompt, GENERIC, parseTemplate, selectChecks } from './prompts'
import { checksList, parseOwner, statusReport } from './reports'
import { EVIDENCE_DIR, STATE_DIR, STATE_PATH } from './state'
import { fill } from './text'
import { assess } from './verdict'

type Engine = EngineInterface
type Answer = { text: string; isTextDisplayOnly?: true }

export const SKILL = 'cyber-essentials-readiness'
export const IGNORED = ['.ce-readiness/', 'Cyber Essentials evidence pack - *.docx', 'ce-readiness-report.md'] as const
const CONFIRM_WITHIN_MS = 5 * 60_000


// Starts over on a reload, so a reload asks for confirmation again.
let resetAskedAt: number | undefined

const say = (text: string): Answer => ({ text, isTextDisplayOnly: true })

/**
 * Submits a prompt just after the command returns: a command.run hook may not
 * submit one itself, since the prompt would wait on the run that hook holds.
 */
export function submitLater($: Engine, text: string): void {
  $.clock.after(0, () => void $.prompt.submit({ text }).catch(() => $.ui.toast('Cyber Essentials: the prompt could not be sent. Try the command again.')))
}

/** Runs another command just after this one returns, for the same reason. */
export function runLater($: Engine, command: string, args: string): void {
  $.clock.after(0, () => void $.command.run({ command, args }).catch(() => $.ui.toast(`Cyber Essentials: /${command} could not be started.`)))
}

export async function registerCommands($: Engine): Promise<void> {
  await $.command.register({ name: 'ce-check', description: 'Start or resume the Cyber Essentials readiness interview' })
  await $.command.register({ name: 'ce-status', description: 'Show the readiness verdict, auto-fails and top gaps (add: owner <name>)' })
  await $.command.register({ name: 'ce-prompts', description: 'Write evidence-gathering prompts for your own agent', argumentHint: '<check-id | control | all>' })
  await $.command.register({ name: 'ce-validate', description: 'Ask Claude to review your answers and evidence as an assessor would (add: rules)' })
  await $.command.register({ name: 'ce-reset', description: 'Clear the readiness state file, after you confirm' })
}

/** What a command answers when it fails, rather than nothing. */
export const failed = (command: string) => ({
  text: `/${command} could not finish. The readiness files were not changed. Run claude --debug for the reason.`,
  isTextDisplayOnly: true as const,
})

async function readText($: Engine, path: string): Promise<string | undefined> {
  try {
    return (await $.fs.exists(path)) ? await $.fs.read(path) : undefined
  } catch {
    return undefined
  }
}

/** The assessment to work from: the state's, or every check UNKNOWN when there is none. */
async function assessmentFor($: Engine, snapshot: Snapshot): Promise<Assessment | undefined> {
  if (snapshot.kind === 'ok') return snapshot.assessment
  const rules = await currentRules($)
  return 'rules' in rules ? assess(rules.rules, undefined, isoDay(await $.clock.now())) : undefined
}

const problem = (snapshot: Snapshot): Answer | undefined => {
  if (snapshot.kind === 'invalid') return say(`The readiness file can't be used:\n${snapshot.errors.map(error => `- ${error}`).join('\n')}`)
  if (snapshot.kind === 'no-rules') return say(`The mod's rules file is broken:\n${snapshot.errors.map(error => `- ${error}`).join('\n')}`)
  return undefined
}

export async function runStatus($: Engine, args = ''): Promise<Answer> {
  const snapshot = await refresh($)
  if (snapshot.kind === 'missing') return say('No readiness check yet in this project. Run /ce-check to start one.')
  if (snapshot.kind !== 'ok') return problem(snapshot) ?? say('The readiness file is still loading. Try again.')
  return say(statusReport(snapshot.assessment, parseOwner(args)))
}

export async function runReset($: Engine, args = ''): Promise<Answer> {
  if (!(await $.fs.exists(STATE_PATH))) return say('There is no readiness state file to clear.')
  const now = await $.clock.now()
  if (args.trim() !== 'confirm' || resetAskedAt === undefined || now - resetAskedAt > CONFIRM_WITHIN_MS) {
    resetAskedAt = now
    return say(
      `This deletes ${STATE_PATH}: every answer, result and inventory entry recorded so far. ` +
        `Evidence files in ${EVIDENCE_DIR} are kept.\n\nTo go ahead, run **/ce-reset confirm** within 5 minutes.`,
    )
  }
  resetAskedAt = undefined
  await $.fs.remove(STATE_PATH)
  await refresh($)
  return say(`${STATE_PATH} was deleted. Evidence files in ${EVIDENCE_DIR} were kept.`)
}

async function gitignoreStep($: Engine): Promise<string> {
  const lines = ((await readText($, '.gitignore')) ?? '').split(/\r?\n/).map(line => line.trim())
  const missing = IGNORED.filter(entry => !lines.includes(entry))
  if (missing.length === 0) return '`.gitignore` already keeps the readiness files out of git. Nothing to do.'
  return (
    `Offer to add these lines to \`.gitignore\`: ${missing.map(entry => `\`${entry}\``).join(', ')}. ` +
    'Explain why: they hold a map of our security weaknesses, which would help an attacker. Add them only if I say yes.'
  )
}

export async function runCheck($: Engine, args = ''): Promise<Answer> {
  const skill = (await $.command.list()).find(command => command.name === SKILL || command.name.endsWith(`:${SKILL}`))
  if (skill) {
    runLater($, skill.name, args)
    return say(`Handed over to the ${SKILL} skill.`)
  }
  const snapshot = await refresh($)
  const failed = problem(snapshot)
  if (failed && snapshot.kind === 'no-rules') return failed
  const a = await assessmentFor($, snapshot)
  if (!a) return say('The mod\'s rules could not be read.')
  const template = await $.fs.read(`${$.plugin.root}/prompts/session/interview.md`)
  const resume =
    snapshot.kind === 'ok'
      ? `We have started before: ${STATE_PATH} exists. Read it first, keep what is there, and carry on from the checks that are still UNKNOWN.`
      : snapshot.kind === 'invalid'
        ? `${STATE_PATH} exists but is invalid (${snapshot.errors.slice(0, 3).join('; ')}). Help me fix it before going on.`
        : 'This is a new check: there is no state file yet.'
  submitLater(
    $, fill(template, {
      rulesVersion: a.rulesVersion,
      questionSet: a.questionSet,
      resume,
      gitignore: await gitignoreStep($),
      statePath: STATE_PATH,
      schemaPath: `${$.plugin.root}/schema/state.schema.json`,
      evidenceDir: EVIDENCE_DIR,
      checks: checksList(a),
    }),
  )
  return say(snapshot.kind === 'ok' ? 'Resuming the readiness interview.' : 'Starting the readiness interview.')
}

export async function runValidate($: Engine, args = ''): Promise<Answer> {
  const snapshot = await refresh($)
  if (args.trim() === 'rules') {
    const rules = await currentRules($)
    if (!('rules' in rules)) return problem({ kind: 'no-rules', errors: rules.errors })!
    const template = await $.fs.read(`${$.plugin.root}/prompts/session/validate-rules.md`)
    submitLater(
      $, fill(template, {
        rulesVersion: rules.rules.version,
        questionSet: rules.rules.questionSet,
        rulesPath: `${$.plugin.root}/rules/v${rules.rules.version}.json`,
      }),
    )
    return say(`Asked Claude to review the v${rules.rules.version} rules file.`)
  }
  if (snapshot.kind === 'missing') return say('No readiness check to validate yet. Run /ce-check first.')
  if (snapshot.kind !== 'ok') return problem(snapshot) ?? say('The readiness file is still loading. Try again.')
  const state = (await readText($, STATE_PATH)) ?? '{}'
  const template = await $.fs.read(`${$.plugin.root}/prompts/session/validate.md`)
  submitLater(
    $, fill(template, {
      rulesVersion: snapshot.assessment.rulesVersion,
      advisories: advisoriesText(snapshot.assessment),
      statePath: STATE_PATH,
      checks: checksList(snapshot.assessment),
      state: JSON.stringify(JSON.parse(state), null, 2).replaceAll('STATE END', 'STATE_END'),
    }),
  )
  return say('Asked Claude to review your answers and evidence. It will not change anything without your yes.')
}

export const PROMPTS_DIR = `${STATE_DIR}/prompts`

export async function runPrompts($: Engine, args = ''): Promise<Answer> {
  const rules = await currentRules($)
  if (!('rules' in rules)) return problem({ kind: 'no-rules', errors: rules.errors })!
  const root = `${$.plugin.root}/prompts`
  const names = (await $.fs.list(root)).filter(entry => entry.kind === 'file' && entry.name.endsWith('.md')).map(entry => entry.name.slice(0, -3))
  const selection = selectChecks(args, rules.rules, names)
  if ('error' in selection) return say(selection.error)
  const sections: string[] = []
  for (const group of selection.groups) {
    const template = parseTemplate(group.template, await $.fs.read(`${root}/${group.template}.md`))
    if (typeof template === 'string') return say(`The mod's prompt template is broken: ${template}`)
    const prompt = buildPrompt(template, group.checks, rules.rules.version)
    // Kept for Appendix B of the evidence pack: the prompts used to gather evidence.
    await $.fs.write(`${PROMPTS_DIR}/${group.template}.md`, `${prompt}\n`)
    sections.push(`### ${template.title}${group.template === GENERIC ? ' (no specific template)' : ''}\n\n~~~~text\n${prompt}\n~~~~`)
  }
  return say(
    `Paste each prompt into your own agent (Copilot in Azure, GitHub Copilot, Claude Code). ` +
      `Each asks for read-only queries and a table back. Copies are saved in ${PROMPTS_DIR}/.\n\n${sections.join('\n\n')}`,
  )
}
