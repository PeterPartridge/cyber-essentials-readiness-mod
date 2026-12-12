import type { Register } from 'claude-code'

import { failed, registerCommands, runCheck, startCheck, runExport, runPrompts, runReset, runStatus, runValidate } from '../src/commands'
import { panelState, toggleControl, watch } from '../src/live'
import { Panel, PANE_ID, PANE_TITLE } from '../src/panel'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await registerCommands($)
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

  on('ui.render', { component: 'Pane', requestId: 'ce-readiness' }, async ($, e) => (
    <Panel
      ui={$.ui.resolve(e)}
      {...await panelState($)}
      onToggle={id => void toggleControl($, id)}
      onStart={() => void startCheck($).catch(() => $.ui.toast('Cyber Essentials: the check could not be started. Type /ce-check instead.'))}
    />
  ))
}
