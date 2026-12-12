import type { Check, PlusRules, Rules } from '../types'
import { validate, type Schema } from './validate'

const AUTO_FAIL_RULES = ['cloud-mfa', 'patch-14-days', 'unsupported-software'] as const

/** Compares "3.3" and "3.10" as versions: negative, 0 or positive. */
export const compareVersions = (a: string, b: string): number => {
  const [aMajor = 0, aMinor = 0] = a.split('.').map(Number)
  const [bMajor = 0, bMinor = 0] = b.split('.').map(Number)
  return aMajor - bMajor || aMinor - bMinor
}

/** The rules version a file name holds ("v3.3.json" → "3.3"), or undefined. */
export const versionOfFile = (name: string): string | undefined =>
  /^v([0-9]+\.[0-9]+)\.json$/.exec(name)?.[1]

/** The newest rules file among the names given, or undefined. */
export const newestRulesFile = (names: readonly string[]): string | undefined =>
  names
    .filter(name => versionOfFile(name) !== undefined)
    .sort((a, b) => compareVersions(versionOfFile(b)!, versionOfFile(a)!))[0]

export const allChecks = (rules: Rules): Check[] => rules.controls.flatMap(control => control.checks)

/**
 * Every fault in a rules file: what its schema refuses, then the rules the
 * schema cannot say. [] when it is sound.
 */
export const checkRules = (rules: unknown, schema: Schema, fileName?: string): string[] => {
  const shape = validate(schema, rules)
  if (shape.length > 0) return shape
  const sound = rules as Rules
  const faults: string[] = []
  if (fileName !== undefined && versionOfFile(fileName) !== sound.version) {
    faults.push(`${fileName}: "version" is ${sound.version}, but the file name says ${versionOfFile(fileName) ?? 'no version'}`)
  }
  const controlIds = sound.controls.map(control => control.id)
  if (new Set(controlIds).size !== controlIds.length) faults.push('a control appears more than once')
  const seen = new Set<string>()
  for (const check of allChecks(sound)) {
    if (seen.has(check.id)) faults.push(`check id "${check.id}" is used more than once`)
    seen.add(check.id)
    if (check.autoFail && check.autoFailRule === undefined) {
      faults.push(`check "${check.id}" is an auto-fail but names no autoFailRule`)
    }
    if (!check.autoFail && check.autoFailRule !== undefined) {
      faults.push(`check "${check.id}" names autoFailRule but is not an auto-fail`)
    }
  }
  for (const rule of AUTO_FAIL_RULES) {
    if (!sound.autoFailRules.some(one => one.id === rule)) faults.push(`auto-fail rule "${rule}" is not described`)
    if (!allChecks(sound).some(check => check.autoFail && check.autoFailRule === rule)) {
      faults.push(`auto-fail rule "${rule}" has no check`)
    }
  }
  return faults
}

/** The plus overlay's file name for a rules version. */
export const plusFileFor = (version: string): string => `plus-v${version}.json`

/** Every fault in a plus overlay, against the base rules it adds to. [] when sound. */
export const checkPlus = (plus: unknown, schema: Schema, base: Rules): string[] => {
  const shape = validate(schema, plus)
  if (shape.length > 0) return shape
  const sound = plus as PlusRules
  const faults: string[] = []
  if (sound.version !== base.version) faults.push(`"version" is ${sound.version}, but the base rules are ${base.version}`)
  const taken = new Set(allChecks(base).map(check => check.id))
  for (const check of sound.controls.flatMap(control => control.checks)) {
    if (taken.has(check.id)) faults.push(`check id "${check.id}" is used more than once`)
    taken.add(check.id)
    if (check.plus !== true) faults.push(`check "${check.id}" must say "plus": true`)
    if (check.autoFail) faults.push(`check "${check.id}" is a plus check, so it cannot be an auto-fail`)
  }
  return faults
}

/** The base rules with the plus checks added to the end of their controls. */
export const withPlus = (rules: Rules, plus: PlusRules): Rules => ({
  ...rules,
  controls: rules.controls.map(control => ({
    ...control,
    checks: [...control.checks, ...plus.controls.filter(extra => extra.id === control.id).flatMap(extra => extra.checks)],
  })),
})
