import type { Register } from 'claude-code'

import { panelState, toggleControl, watch } from '../src/live'
import { Panel, PANE_ID, PANE_TITLE } from '../src/panel'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    void $.ui.open({ id: PANE_ID, title: PANE_TITLE })
    await watch($)
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: 'ce-readiness' }, async ($, e) => (
    <Panel
      ui={$.ui.resolve(e)}
      {...await panelState($)}
      onToggle={id => void toggleControl($, id)}
      onStart={() => void $.command.run({ command: 'ce-check' })}
    />
  ))
}
