// Writes the evidence pack and the Markdown report into the readiness folder.
// Called each time the answers change, so the documents are always current,
// and by /ce-export to write them again on request.

import type { EngineInterface } from 'claude-code'

import type { Assessment, State } from '../types'
import { packBase64, type EmbeddedImage } from './export/docx'
import { imageInfo, looksLikeImage } from './export/images'
import { markdownReport } from './export/markdown'
import { packModel } from './export/model'
import { isoDay } from './format'
import { EVIDENCE, inFolder, PROMPTS, REPORT_FILE, STATE_FILE } from './location'
import { evidenceRelative, isEvidencePath } from './state'

type Engine = EngineInterface

const MAX_IMAGE_BYTES = 4 * 1024 * 1024

export type Written = { files: string[]; screenshots: number; skipped: string[] }

/**
 * Reads one image attachment for the pack, only if it really is a file inside
 * the folder's evidence/ once links and ".." are resolved. Answers the image,
 * or why it was left out.
 */
export async function readEvidenceImage($: Engine, folder: string, path: string, evidenceRoot: string | undefined): Promise<EmbeddedImage | string> {
  if (!isEvidencePath(path) || evidenceRoot === undefined) return 'left out: not inside evidence/'
  const full = inFolder(folder, evidenceRelative(path))
  try {
    const stat = await $.fs.stat(full, { resolve: true })
    if (stat.kind !== 'file' || !stat.realPath?.startsWith(`${evidenceRoot}/`)) return 'left out: not a file inside evidence/'
    if (stat.size > MAX_IMAGE_BYTES) return 'left out: larger than 4 MB'
    const { base64 } = await $.fs.read(full, { as: 'bytes' })
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
    const info = imageInfo(bytes)
    return info ? { bytes, info } : 'left out: not a PNG, JPEG, GIF or BMP image'
  } catch {
    return 'left out: file not found'
  }
}

/** The agent prompts saved by /ce-prompts, for Appendix B. */
export async function savedPrompts($: Engine, folder: string): Promise<{ title: string; text: string }[]> {
  try {
    const dir = inFolder(folder, PROMPTS)
    const entries = await $.fs.list(dir)
    const prompts: { title: string; text: string }[] = []
    for (const entry of entries.filter(one => one.kind === 'file' && one.name.endsWith('.md')).sort((a, b) => a.name.localeCompare(b.name))) {
      prompts.push({ title: `Agent prompt: ${entry.name.slice(0, -3)}`, text: (await $.fs.read(inFolder(dir, entry.name))).trim() })
    }
    return prompts
  } catch {
    return []
  }
}

/** Writes the Word evidence pack (unless `wantsWord` is false) and the Markdown report into the folder. Throws when a write fails. */
export async function writeDocuments($: Engine, folder: string, assessment: Assessment, wantsWord: boolean): Promise<Written> {
  const state = JSON.parse(await $.fs.read(inFolder(folder, STATE_FILE))) as State
  const generatedOn = isoDay(await $.clock.now())

  const images: Record<string, EmbeddedImage> = {}
  const notes: Record<string, string> = {}
  if (wantsWord) {
    let evidenceRoot: string | undefined
    try {
      evidenceRoot = (await $.fs.stat(inFolder(folder, EVIDENCE), { resolve: true })).realPath
    } catch {
      evidenceRoot = undefined
    }
    for (const attachment of (state.results ?? []).flatMap(result => result.attachments ?? [])) {
      if (!looksLikeImage(attachment.path) || attachment.path in images) continue
      const image = await readEvidenceImage($, folder, attachment.path, evidenceRoot)
      if (typeof image === 'string') notes[attachment.path] = image
      else images[attachment.path] = image
    }
  }

  const model = packModel({ assessment, state, generatedOn, notes, prompts: await savedPrompts($, folder) })
  const files: string[] = []
  if (wantsWord) {
    await $.fs.write(inFolder(folder, model.fileName), { base64: await packBase64(model, images) })
    files.push(model.fileName)
  }
  await $.fs.write(inFolder(folder, REPORT_FILE), markdownReport(model))
  files.push(REPORT_FILE)
  return { files, screenshots: Object.keys(images).length, skipped: Object.entries(notes).map(([path, note]) => `${path}: ${note}`) }
}
