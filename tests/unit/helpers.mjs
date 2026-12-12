import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export const ROOT = join(import.meta.dirname, '..', '..')
export const readJson = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'))
export const list = (dir) => readdirSync(join(ROOT, dir))
export const clone = (value) => structuredClone(value)
export const readText = (path) => readFileSync(join(ROOT, path), 'utf8')
