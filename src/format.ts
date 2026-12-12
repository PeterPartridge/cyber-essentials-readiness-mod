import type { Status } from '../types'

/** How a status reads everywhere: a word and an icon, never colour alone. */
export const STATUS: Record<Status, { word: string; icon: string; color: 'success' | 'error' | 'warning' }> = {
  pass: { word: 'PASS', icon: '✓', color: 'success' },
  fail: { word: 'FAIL', icon: '✗', color: 'error' },
  unknown: { word: 'UNKNOWN', icon: '?', color: 'warning' },
}

export const statusLabel = (status: Status): string => `${STATUS[status].icon} ${STATUS[status].word}`

export const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-12-10" or an ISO time → "10 Dec 2026"; anything else as given. */
export const formatDate = (value: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined
  return match && month ? `${Number(match[3])} ${month} ${match[1]}` : value
}

/** Today as YYYY-MM-DD (UTC) from a clock reading in milliseconds. */
export const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

/** The first line of a text, cut to `max` characters. */
export const oneLine = (text: string, max = 140): string => {
  const line = text.split(/\r?\n/, 1)[0]?.trim() ?? ''
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

const DAY_MS = 86_400_000

/** Whole days from `today` (YYYY-MM-DD) to `date` (YYYY-MM-DD); negative once past. */
export const daysBetween = (today: string, date: string): number =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS)
