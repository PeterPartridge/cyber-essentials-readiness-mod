import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { folderKey, folderProblem, inFolder } from '../../src/location.ts'

describe('folderProblem', () => {
  for (const folder of ['C:\\Users\\me\\Documents\\Cyber Essentials', 'd:/ce', '/home/me/Documents/Cyber Essentials', ' /srv/ce ']) {
    test(`accepts ${JSON.stringify(folder)}`, () => assert.equal(folderProblem(folder), undefined))
  }
  for (const [folder, reason] of [
    ['', /full path/], ['   ', /full path/], [42, /full path/], [undefined, /full path/],
    ['Documents\\ce', /full path/], ['ce', /full path/], ['./ce', /full path/],
    ['~/Documents', /~ is not expanded/],
    ['\\\\server\\share\\ce', /network share/], ['//server/share', /network share/],
    ['https://example.com/ce', /not a link/], ['file:///C:/ce', /not a link/],
    ['C:\\ce\\..\\Windows', /\.\./], ['/home/me/../root', /\.\./],
    ['C:\\ce\u0007', /control characters/], ['/a\nb', /control characters/],
    [`/${'a'.repeat(401)}`, /too long/],
  ]) {
    test(`refuses ${JSON.stringify(folder)}`, () => assert.match(folderProblem(folder) ?? '', reason))
  }
})

describe('inFolder', () => {
  test('joins parts with /', () => assert.equal(inFolder('/home/me/ce', 'evidence', 'a.png'), '/home/me/ce/evidence/a.png'))
  test('drops trailing slashes of either kind', () => {
    assert.equal(inFolder('C:\\ce\\', 'state.json'), 'C:\\ce/state.json')
    assert.equal(inFolder('/ce//', 'state.json'), '/ce/state.json')
  })
})

describe('folderKey', () => {
  test('keeps one folder per project', () => assert.notEqual(folderKey('/a'), folderKey('/b')))
})
