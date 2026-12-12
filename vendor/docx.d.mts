// The part of docx's API the mod uses, declared loosely: the package's own
// declarations need Node's types, which a mod does not have.
type Options = Record<string, unknown>

export declare const AlignmentType: { readonly LEFT: 'left'; readonly CENTER: 'center'; readonly RIGHT: 'right' }
export declare const HeadingLevel: { readonly TITLE: 'Title'; readonly HEADING_1: 'Heading1'; readonly HEADING_2: 'Heading2' }
export declare const PageNumber: { readonly CURRENT: 'CURRENT'; readonly TOTAL_PAGES: 'TOTAL_PAGES' }
export declare const WidthType: { readonly PERCENTAGE: 'pct' }

export declare class Document {
  constructor(options: Options)
}
export declare class Paragraph {
  constructor(options: Options | string)
}
export declare class TextRun {
  constructor(options: Options | string)
}
export declare class ImageRun {
  constructor(options: Options)
}
export declare class Table {
  constructor(options: Options)
}
export declare class TableRow {
  constructor(options: Options)
}
export declare class TableCell {
  constructor(options: Options)
}
export declare class TableOfContents {
  constructor(alias?: string, options?: Options)
}
export declare class Header {
  constructor(options: Options)
}
export declare class Footer {
  constructor(options: Options)
}
export declare const Packer: { toBase64String(document: Document): Promise<string> }
