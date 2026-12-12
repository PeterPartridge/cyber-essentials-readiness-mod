import type { State } from '../types'
import { validate, type Schema } from './validate'

export const STATE_DIR = '.ce-readiness'
export const STATE_PATH = `${STATE_DIR}/state.json`
export const EVIDENCE_DIR = `${STATE_DIR}/evidence/`

export type Loaded =
  | { kind: 'missing' }
  | { kind: 'invalid'; errors: string[] }
  | { kind: 'ok'; state: State }

/**
 * Whether an attachment path stays inside .ce-readiness/evidence/: relative,
 * no "." or ".." segment, no empty segment, no backslash, no control
 * character. The schema says the same; this is the check code relies on.
 */
export const isEvidencePath = (path: string): boolean => {
  if (!path.startsWith(EVIDENCE_DIR) || /[\\\u0000-\u001f]/.test(path)) return false
  const rest = path.slice(EVIDENCE_DIR.length).split('/')
  return rest.length > 0 && rest.every(part => part !== '' && part !== '.' && part !== '..')
}

/** Reads the state file's text: never throws, whatever the text holds. */
export const parseState = (text: string | undefined, schema: Schema): Loaded => {
  if (text === undefined) return { kind: 'missing' }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    return { kind: 'invalid', errors: [`not valid JSON: ${error instanceof Error ? error.message : 'parse failed'}`] }
  }
  const errors = validate(schema, value)
  const state = value as State
  for (const [index, result] of (errors.length === 0 ? state.results ?? [] : []).entries()) {
    for (const attachment of result.attachments ?? []) {
      if (!isEvidencePath(attachment.path)) {
        errors.push(`results[${index}].attachments: "${attachment.path}" is outside ${EVIDENCE_DIR}`)
      }
    }
  }
  return errors.length > 0 ? { kind: 'invalid', errors } : { kind: 'ok', state }
}
