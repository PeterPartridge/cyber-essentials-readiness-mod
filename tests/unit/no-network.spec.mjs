import assert from 'node:assert/strict'
import { test } from 'node:test'

import { networkFaults } from '../../scripts/check-no-network.mjs'

const report = (calls, extra = {}) => ({ contents: [{ modules: [{ path: 'hooks/register.tsx', uses: { calls } }] }], hosts: { named: [] }, provides: {}, ...extra })

test('local engine calls pass', () => assert.deepEqual(networkFaults(report(['fs.read', 'ui.toast', 'clock.every'])), []))
test('a network or process call fails', () => {
  assert.deepEqual(networkFaults(report(['fs.read', 'http.fetch', 'process.spawn'])), [
    'hooks/register.tsx calls $.http.fetch',
    'hooks/register.tsx calls $.process.spawn',
  ])
})
test('a named host or an MCP server fails', () => {
  assert.equal(networkFaults(report([], { hosts: { named: ['example.com'] } })).length, 1)
  assert.deepEqual(networkFaults(report([], { provides: { mcpServers: [{}] } })), ['provides mcpServers'])
})
test('a report with no module fails rather than passing on nothing', () => {
  assert.deepEqual(networkFaults({ contents: [] }), ['validate read no module, so nothing was checked'])
})
