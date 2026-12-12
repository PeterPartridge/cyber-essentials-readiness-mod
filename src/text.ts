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
