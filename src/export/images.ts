// Reads an image's type and size from its first bytes, so the evidence pack
// can scale it to the page. Only formats Word embeds are recognised.

export type ImageInfo = { type: 'png' | 'jpg' | 'gif' | 'bmp'; width: number; height: number }

const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|bmp)$/i

export const looksLikeImage = (path: string): boolean => IMAGE_EXTENSIONS.test(path)

const u16be = (b: Uint8Array, at: number): number => (b[at]! << 8) | b[at + 1]!
const u16le = (b: Uint8Array, at: number): number => b[at]! | (b[at + 1]! << 8)
const u32be = (b: Uint8Array, at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0
const i32le = (b: Uint8Array, at: number): number => b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16) | (b[at + 3]! << 24)

export const imageInfo = (b: Uint8Array): ImageInfo | undefined => {
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { type: 'png', width: u32be(b, 16), height: u32be(b, 20) }
  }
  if (b.length >= 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    return { type: 'gif', width: u16le(b, 6), height: u16le(b, 8) }
  }
  if (b.length >= 26 && b[0] === 0x42 && b[1] === 0x4d) {
    return { type: 'bmp', width: Math.abs(i32le(b, 18)), height: Math.abs(i32le(b, 22)) }
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let at = 2
    while (at + 9 < b.length) {
      if (b[at] !== 0xff) return undefined
      const marker = b[at + 1]!
      const length = u16be(b, at + 2)
      // Start-of-frame markers carry the size; C4, C8 and CC are not frames.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { type: 'jpg', width: u16be(b, at + 7), height: u16be(b, at + 5) }
      }
      at += 2 + length
    }
  }
  return undefined
}

/** Scales to fit `maxWidth` pixels across, keeping the aspect ratio; never enlarges. */
export const fitWidth = (info: ImageInfo, maxWidth: number): { width: number; height: number } => {
  const scale = Math.min(1, maxWidth / Math.max(1, info.width))
  return { width: Math.round(info.width * scale), height: Math.round(info.height * scale) }
}
