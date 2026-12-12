import type { State } from '../types'
import { validate, type Schema } from './validate'

/** Where an attachment path starts: inside the readiness folder's evidence/, or the pre-0.2 project form. */
const EVIDENCE_PREFIXES = ['evidence/', '.ce-readiness/evidence/'] as const

export type Loaded =
  | { kind: 'missing' }
  | { kind: 'invalid'; errors: string[] }
  | { kind: 'ok'; state: State }

/**
 * Whether an attachment path stays inside the readiness folder's evidence/:
 * relative, no "." or ".." segment, no empty segment, no backslash, no control
 * character. The schema says the same; this is the check code relies on.
 */
export const isEvidencePath = (path: string): boolean => {
  const prefix = EVIDENCE_PREFIXES.find(start => path.startsWith(start))
  if (prefix === undefined || /[\\\u0000-\u001f]/.test(path)) return false
  const rest = path.slice(prefix.length).split('/')
  return rest.length > 0 && rest.every(part => part !== '' && part !== '.' && part !== '..')
}

/** An attachment path as it sits inside the readiness folder (evidence/…), the pre-0.2 prefix dropped. */
export const evidenceRelative = (path: string): string =>
  path.startsWith('.ce-readiness/') ? path.slice('.ce-readiness/'.length) : path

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
        errors.push(`results[${index}].attachments: "${attachment.path}" is outside evidence/`)
      }
    }
  }
  return errors.length > 0 ? { kind: 'invalid', errors } : { kind: 'ok', state }
}
