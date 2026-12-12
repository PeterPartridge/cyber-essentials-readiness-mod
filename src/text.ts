// Text helpers shared by the commands, the report and the prompts.

/**
 * Escapes Markdown so a value from the state file shows as typed in the chat
 * and in the report: it cannot become a link, an image, a heading or code.
 */
export const md = (value: string | undefined): string =>
  (value ?? '').replace(/[\\`*_{}[\]()<>#+!|~]/g, char => `\\${char}`).replace(/\r?\n/g, ' ')

/** Fills {{name}} placeholders; an unknown one is left as written, so a test can catch it. */
export const fill = (template: string, values: Readonly<Record<string, string>>): string =>
  template.replace(/\{\{([a-zA-Z]+)\}\}/g, (whole, name: string) => values[name] ?? whole)

/** The {{name}} placeholders a template still holds. */
export const unfilled = (text: string): string[] => [...text.matchAll(/\{\{([a-zA-Z]+)\}\}/g)].map(match => match[1]!)

/**
 * Text in a fenced block whose fence is longer than any run of backticks in
 * it, so the text cannot close the block early and be read as instructions.
 */
export const fenced = (text: string, language = ''): string => {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map(match => match[0].length))
  const fence = '`'.repeat(Math.max(3, longest + 1))
  return `${fence}${language}\n${text}\n${fence}`
}
