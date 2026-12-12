// Fails if the mod could reach the network. It reads what `claude plugin validate --json`
// says the mod calls, and allows only the engine nouns that stay on this machine.
// Run: node scripts/check-no-network.mjs

import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/** Engine nouns that stay on this machine. Anything else (http, process, mcp, model…) fails. */
export const LOCAL_NOUNS = ['clock', 'command', 'fs', 'prompt', 'session', 'state', 'store', 'tool', 'ui']

/** Every reason the validate report says the mod might reach the network. [] when it can't. */
export const networkFaults = (report) => {
  const faults = []
  for (const content of report.contents ?? []) {
    for (const module of content.modules ?? []) {
      for (const call of module.uses?.calls ?? []) {
        if (!LOCAL_NOUNS.includes(call.split('.')[0])) faults.push(`${module.path ?? 'module'} calls $.${call}`)
      }
    }
  }
  for (const host of report.hosts?.named ?? []) faults.push(`names a host: ${JSON.stringify(host)}`)
  const provides = report.provides ?? {}
  for (const kind of ['mcpServers', 'lspServers', 'monitors', 'bin']) {
    if ((provides[kind] ?? []).length > 0) faults.push(`provides ${kind}`)
  }
  if ((report.contents ?? []).every(content => (content.modules ?? []).length === 0)) faults.push('validate read no module, so nothing was checked')
  return faults
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const report = JSON.parse(execFileSync('claude', ['plugin', 'validate', '--json', root], { encoding: 'utf8' }))
  const faults = networkFaults(report)
  if (faults.length > 0) {
    console.error(`The mod could reach the network:\n${faults.map(f => `- ${f}`).join('\n')}`)
    process.exit(1)
  }
  console.log('No network: the mod only calls', LOCAL_NOUNS.map(n => `$.${n}`).join(', '))
}
