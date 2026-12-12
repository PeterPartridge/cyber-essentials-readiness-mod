// A small JSON Schema checker for the keywords this project's schemas use.
// The mod cannot load npm packages at run time, so it cannot use ajv; the
// tests check every fixture with ajv too, so the two cannot drift apart.

export type Schema = {
  type?: string | string[]
  const?: unknown
  enum?: unknown[]
  required?: string[]
  properties?: Record<string, Schema>
  additionalProperties?: boolean
  items?: Schema
  minItems?: number
  maxItems?: number
  minLength?: number
  maxLength?: number
  minimum?: number
  pattern?: string
  [other: string]: unknown
}

const SUPPORTED = new Set([
  '$schema', '$id', 'title', 'description',
  'type', 'const', 'enum', 'required', 'properties', 'additionalProperties',
  'items', 'minItems', 'maxItems', 'minLength', 'maxLength', 'minimum', 'pattern',
])

const typeOf = (value: unknown): string => {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number'
  return typeof value
}

const matchesType = (value: unknown, type: string): boolean => {
  const actual = typeOf(value)
  return actual === type || (type === 'number' && actual === 'integer')
}

const show = (value: unknown): string => JSON.stringify(value)

/** Every keyword in the schema that this checker does not understand. */
export const unsupportedKeywords = (schema: Schema, at = '#'): string[] => {
  const found: string[] = []
  for (const [key, value] of Object.entries(schema)) {
    if (!SUPPORTED.has(key)) found.push(`${at}/${key}`)
    if (key === 'properties') {
      for (const [name, sub] of Object.entries(value as Record<string, Schema>)) {
        found.push(...unsupportedKeywords(sub, `${at}/properties/${name}`))
      }
    }
    if (key === 'items') found.push(...unsupportedKeywords(value as Schema, `${at}/items`))
  }
  return found
}

/** Checks a value against a schema; answers one message per fault, [] when valid. */
export const validate = (schema: Schema, value: unknown, at = ''): string[] => {
  const where = at === '' ? '(root)' : at
  const types = schema.type === undefined ? [] : [schema.type].flat()
  if (types.length > 0 && !types.some(type => matchesType(value, type))) {
    return [`${where}: expected ${types.join(' or ')}, got ${typeOf(value)}`]
  }
  const errors: string[] = []
  if ('const' in schema && value !== schema.const) {
    errors.push(`${where}: must be ${show(schema.const)}`)
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${where}: must be one of ${schema.enum.map(show).join(', ')}`)
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${where}: must be at least ${schema.minLength} characters`)
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${where}: must be at most ${schema.maxLength} characters`)
    }
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(value)) {
      errors.push(`${where}: does not match the expected format`)
    }
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) {
    errors.push(`${where}: must be ${schema.minimum} or more`)
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${where}: needs at least ${schema.minItems} items`)
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${where}: allows at most ${schema.maxItems} items`)
    }
    if (schema.items) {
      value.forEach((item, index) => errors.push(...validate(schema.items!, item, `${at}[${index}]`)))
    }
  }
  if (typeOf(value) === 'object') {
    const record = value as Record<string, unknown>
    for (const name of schema.required ?? []) {
      if (!(name in record)) errors.push(`${where}: missing "${name}"`)
    }
    for (const [name, item] of Object.entries(record)) {
      const sub = schema.properties?.[name]
      const path = at === '' ? name : `${at}.${name}`
      if (sub) errors.push(...validate(sub, item, path))
      else if (schema.additionalProperties === false) errors.push(`${path}: is not allowed`)
    }
  }
  return errors
}
