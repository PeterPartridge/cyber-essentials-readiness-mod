import type { Register } from 'claude-code'

import { answerCheck, failed, registerCommands, runCheck, startCheck, runExport, runPrompts, runReset, runStatus, runValidate } from '../src/commands'
import { panelState, toggleControl, watch } from '../src/live'
import { Panel, PANE_ID, PANE_TITLE } from '../src/panel'
import { registerTools, runSaveAnswers, runSetFolder } from '../src/tools'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await registerCommands($)
    // Without its tools Claude can't save answers, but the pane and commands still work.
    await registerTools($).catch(() => $.ui.toast('Cyber Essentials: Claude could not be given its save tools. Restart the session to try again.'))
    void $.ui.open({ id: PANE_ID, title: PANE_TITLE })
    await watch($)
    return next(e)
  })

  on('command.run', { command: 'ce-check' }, ($, e) => runCheck($, e.args)).catch(() => failed('ce-check'))
  on('command.run', { command: 'ce-status' }, ($, e) => runStatus($, e.args)).catch(() => failed('ce-status'))
  on('command.run', { command: 'ce-prompts' }, ($, e) => runPrompts($, e.args)).catch(() => failed('ce-prompts'))
  on('command.run', { command: 'ce-validate' }, ($, e) => runValidate($, e.args)).catch(() => failed('ce-validate'))
  on('command.run', { command: 'ce-export' }, ($, e) => runExport($, e.args)).catch(() => failed('ce-export'))
  on('command.run', { command: 'ce-reset' }, ($, e) => runReset($, e.args)).catch(() => failed('ce-reset'))

  on('tool.run', { tool: 'mcp__cyber-essentials-readiness-mod__set_folder' }, ($, e) =>
    runSetFolder($, e.folder),
  ).catch(() => ({ deny: 'The folder could not be set. Nothing was changed.' }))
  on('tool.run', { tool: 'mcp__cyber-essentials-readiness-mod__save_answers' }, ($, e) =>
    runSaveAnswers($, { organisation: e.organisation, certificate: e.certificate, inventory: e.inventory, results: e.results }),
  ).catch(() => ({ deny: 'The answers could not be saved. Nothing was changed: try again.' }))

  on('ui.render', { component: 'Pane', requestId: 'ce-readiness' }, async ($, e) => (
    <Panel
      ui={$.ui.resolve(e)}
      {...await panelState($)}
      onToggle={id => void toggleControl($, id)}
      onStart={() => void startCheck($).catch(() => $.ui.toast('Cyber Essentials: the check could not be started. Type /ce-check instead.'))}
      onAnswer={checkId =>
        void answerCheck($, checkId)
          .then(text => $.ui.toast(`Cyber Essentials: ${text}`))
          .catch(() => $.ui.toast('Cyber Essentials: that check could not be opened. Ask Claude about it in the chat instead.'))
      }
    />
  ))
}
