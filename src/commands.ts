// The slash commands. Each answers in the chat; the ones that change or
// delete files ask for confirmation there first.

import type { EngineInterface } from 'claude-code'

import type { Assessment, Snapshot } from '../types'
import { advisoriesText } from './advisories'
import { isoDay } from './format'
import { currentRules, refresh } from './live'
import { buildPrompt, GENERIC, parseTemplate, selectChecks } from './prompts'
import { checksList, parseOwner, statusReport } from './reports'
import { EVIDENCE, forgetFolder, inFolder, locate, PROMPTS, STATE_FILE } from './location'
import { writeDocuments } from './pack'
import { fenced, fill } from './text'
import { oneLine, STATUS } from './format'
import { assess } from './verdict'

type Engine = EngineInterface
type Answer = { text: string; isTextDisplayOnly?: true; context?: string[] }

export const SKILL = 'cyber-essentials-readiness'
const CONFIRM_WITHIN_MS = 5 * 60_000


// Starts over on a reload, so a reload asks for confirmation again.
let resetAskedAt: number | undefined

/**
 * The person sees `text`; the model reads the same words as `context`. Without
 * the context, a command run on Claude's behalf would answer Claude with nothing.
 */
const say = (text: string): Answer => ({ text, isTextDisplayOnly: true, context: [text] })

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
  await $.command.register({ name: 'ce-export', description: 'Write the Word evidence pack, Markdown report and a copy of the state', argumentHint: '[md]' })
  await $.command.register({ name: 'ce-reset', description: 'Clear the readiness state file, after you confirm' })
}

/** What a command answers when it fails, rather than nothing. */
export const failed = (command: string) => {
  const text = `/${command} could not finish. The readiness files were not changed. Run claude --debug for the reason.`
  return { text, isTextDisplayOnly: true as const, context: [text] }
}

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
  const location = await locate($)
  const path = location && inFolder(location.folder, STATE_FILE)
  if (!location || !path || !(await $.fs.exists(path))) {
    if (location && !location.isLegacy) await forgetFolder($)
    await refresh($)
    return say('There are no readiness answers to clear.')
  }
  const now = await $.clock.now()
  if (args.trim() !== 'confirm' || resetAskedAt === undefined || now - resetAskedAt > CONFIRM_WITHIN_MS) {
    resetAskedAt = now
    return say(
      `This deletes ${path}: every answer, result and inventory entry recorded so far, and the mod forgets the folder. ` +
        `Evidence files and the documents already in ${location.folder} are kept.\n\nTo go ahead, run **/ce-reset confirm** within 5 minutes.`,
    )
  }
  resetAskedAt = undefined
  await $.fs.remove(path)
  if (!location.isLegacy) await forgetFolder($)
  await refresh($)
  return say(`${path} was deleted. Evidence files and documents in ${location.folder} were kept.`)
}

/** Step 1 of the interview: where the answers live. */
const locationStep = (folder: string | undefined): string =>
  folder === undefined
    ? 'Ask me which folder on this computer the readiness answers, evidence and evidence pack should live in. ' +
      'Suggest a folder in my Documents named "Cyber Essentials", as a full path, and say why it should not be a shared or synced folder: ' +
      'it will hold a map of our security weaknesses. Do not choose for me. Once I answer, call the `set_folder` tool with the full path.'
    : `They live in \`${folder}\`. Tell me so in one line and carry on. If I want them somewhere else, call \`set_folder\` with the new full path.`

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
  const [template, groundRules] = await Promise.all([readSessionPrompt($, 'interview'), readSessionPrompt($, 'ground-rules')])
  const folder = snapshot.kind === 'ok' || snapshot.kind === 'invalid' || snapshot.kind === 'missing' ? snapshot.folder : undefined
  const resume =
    snapshot.kind === 'ok'
      ? `We have started before. The answers so far are in ${inFolder(snapshot.folder, STATE_FILE)}: read them first, keep what is there, and carry on from the checks that are still UNKNOWN.`
      : snapshot.kind === 'invalid'
        ? `${inFolder(snapshot.folder, STATE_FILE)} exists but is invalid (${snapshot.errors.slice(0, 3).join('; ')}). Help me fix it before going on.`
        : 'This is a new check: there are no answers yet.'
  submitLater(
    $, fill(template, {
      rulesVersion: a.rulesVersion,
      questionSet: a.questionSet,
      resume,
      groundRules,
      location: locationStep(folder),
      schemaPath: `${$.plugin.root}/schema/state.schema.json`,
      evidenceDir: folder ? inFolder(folder, EVIDENCE) : `the ${EVIDENCE} folder inside the answers folder`,
      checks: checksList(a),
    }),
  )
  return say(snapshot.kind === 'ok' ? 'Resuming the readiness interview.' : 'Starting the readiness interview.')
}

/**
 * The pane's Start button. It calls runCheck itself: a plugin's own
 * $.command.run skips that plugin's command.run hooks, so running /ce-check
 * from the pane would never reach the mod.
 */
/** One of the prompts the mod gives Claude itself, from prompts/session/. */
async function readSessionPrompt($: Engine, name: string): Promise<string> {
  return (await $.fs.read(`${$.plugin.root}/prompts/session/${name}.md`)).trimEnd()
}

/**
 * Starts a short interview about one check, from its "Answer this check"
 * button: what is recorded now, what has changed, then a save of that check
 * alone. Returns what the toast says.
 */
export async function answerCheck($: Engine, checkId: string): Promise<string> {
  const snapshot = await refresh($)
  if (snapshot.kind !== 'ok') return 'There are no answers to update yet. Press Start the check first.'
  const a = snapshot.assessment
  const view = a.controls.flatMap(control => control.checks).find(candidate => candidate.check.id === checkId)
  if (view === undefined) return 'That check is not in the current rules. Run /ce-check instead.'
  const [template, groundRules] = await Promise.all([readSessionPrompt($, 'answer-check'), readSessionPrompt($, 'ground-rules')])
  const { check, result } = view
  submitLater(
    $, fill(template, {
      rulesVersion: a.rulesVersion,
      questionSet: a.questionSet,
      checkId: check.id,
      control: view.controlName,
      requirement: check.text,
      mustPass: check.autoFail ? '- **Must-pass:** this is an auto-fail. If it fails, the whole assessment fails.\n' : '',
      evidenceHint: check.evidenceHint,
      statePath: inFolder(snapshot.folder, STATE_FILE),
      current: result
        ? fenced(JSON.stringify(result, null, 2), 'json')
        : `Nothing is recorded yet: it counts as ${STATUS.unknown.word}.`,
      evidenceDir: inFolder(snapshot.folder, EVIDENCE),
      groundRules,
    }),
  )
  return `Answering: ${oneLine(check.text, 80)}`
}

export async function startCheck($: Engine): Promise<void> {
  const answer = await runCheck($)
  $.ui.toast(`Cyber Essentials: ${answer.text}`)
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
  const statePath = inFolder(snapshot.folder, STATE_FILE)
  const state = (await readText($, statePath)) ?? '{}'
  const template = await $.fs.read(`${$.plugin.root}/prompts/session/validate.md`)
  submitLater(
    $, fill(template, {
      rulesVersion: snapshot.assessment.rulesVersion,
      advisories: advisoriesText(snapshot.assessment),
      statePath,
      checks: checksList(snapshot.assessment),
      state: JSON.stringify(JSON.parse(state), null, 2).replaceAll('STATE END', 'STATE_END'),
    }),
  )
  return say('Asked Claude to review your answers and evidence. It will not change anything without your yes.')
}

export async function runPrompts($: Engine, args = ''): Promise<Answer> {
  const rules = await currentRules($)
  if (!('rules' in rules)) return problem({ kind: 'no-rules', errors: rules.errors })!
  const root = `${$.plugin.root}/prompts`
  const names = (await $.fs.list(root)).filter(entry => entry.kind === 'file' && entry.name.endsWith('.md')).map(entry => entry.name.slice(0, -3))
  const selection = selectChecks(args, rules.rules, names)
  if ('error' in selection) return say(selection.error)
  const location = await locate($)
  const promptsDir = location && inFolder(location.folder, PROMPTS)
  const sections: string[] = []
  for (const group of selection.groups) {
    const template = parseTemplate(group.template, await $.fs.read(`${root}/${group.template}.md`))
    if (typeof template === 'string') return say(`The mod's prompt template is broken: ${template}`)
    const prompt = buildPrompt(template, group.checks, rules.rules.version)
    // Kept for Appendix B of the evidence pack: the prompts used to gather evidence.
    if (promptsDir) await $.fs.write(inFolder(promptsDir, `${group.template}.md`), `${prompt}\n`)
    sections.push(`### ${template.title}${group.template === GENERIC ? ' (no specific template)' : ''}\n\n~~~~text\n${prompt}\n~~~~`)
  }
  return say(
    `Paste each prompt into your own agent (Copilot in Azure, GitHub Copilot, Claude Code). ` +
      `Each asks for read-only queries and a table back.${promptsDir ? ` Copies are saved in ${promptsDir}, for the evidence pack.` : ''}\n\n${sections.join('\n\n')}`,
  )
}

export async function runExport($: Engine, args = ''): Promise<Answer> {
  const snapshot = await refresh($)
  if (snapshot.kind === 'missing') return say('Nothing to write yet. Run /ce-check first.')
  if (snapshot.kind !== 'ok') return problem(snapshot) ?? say('The readiness file is still loading. Try again.')
  const wantsWord = args.trim().toLowerCase() !== 'md'
  const written = await writeDocuments($, snapshot.folder, snapshot.assessment, wantsWord)
  return say(
    [
      `The evidence pack is rebuilt every time an answer is saved, so this is only needed to write it again now. Written to ${snapshot.folder}:`,
      ...written.files.map(file => `- ${file}${file.endsWith('.docx') ? ` (${written.screenshots} screenshot${written.screenshots === 1 ? '' : 's'} embedded)` : ''}`),
      ...(written.skipped.length > 0 ? ['', 'Attachments not embedded:', ...written.skipped.map(line => `- ${line}`)] : []),
      '',
      'These files map your security weaknesses. Keep them out of git, shared drives and email, and share them only with the people preparing the assessment.',
      ...(wantsWord ? ['When Word asks to update fields on opening, choose Yes: that fills the table of contents.'] : []),
    ].join('\n'),
  )
}
