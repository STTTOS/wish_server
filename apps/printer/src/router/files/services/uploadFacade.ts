import { basename } from 'path'

export type ChatTextPreviewLine = {
  nickName: string
  text: string
  at: string
}

export type ChatTextJobMeta = {
  sourceKind: 'chatText'
  chatBubbleCount: number
  chatPreview: ChatTextPreviewLine[]
}

/** Customer-facing print intent from public upload (mini program / H5). */
export type PublicPrintOptions = {
  color: 'bw' | 'color'
  paperSize: 'A4' | 'A3'
  duplex: boolean
  copies: number
  chatMeta?: ChatTextJobMeta
}

export class PrintOptionsParseError extends Error {
  status = 400
  constructor(message: string) {
    super(message)
    this.name = 'PrintOptionsParseError'
  }
}

export function guessMime(ext: string, fallback?: string | null) {
  const map: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx':
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx':
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.cdr': 'application/x-coreldraw',
    '.zip': 'application/zip',
    '.rar': 'application/vnd.rar',
    '.7z': 'application/x-7z-compressed',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.bmp': 'image/bmp',
    '.tif': 'image/tiff',
    '.tiff': 'image/tiff'
  }
  return map[ext] || fallback || 'application/octet-stream'
}

export function sanitizeFileName(name: string) {
  return name.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 180)
}

/**
 * Prefer explicit client `fileName` / `originalName`; fall back to basename.
 */
export function resolveOriginalName(
  preferred: unknown,
  fallbackName?: string | null,
  fallback = 'file'
): string {
  const fromForm =
    typeof preferred === 'string' && preferred.trim() ? preferred.trim() : ''
  const raw = fromForm || (fallbackName || '').trim() || fallback
  const base = basename(raw)
  return base.slice(0, 500) || fallback
}

function parseDuplex(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'number') return raw !== 0
  if (typeof raw === 'string') {
    const v = raw.trim().toLowerCase()
    if (v === 'true' || v === '1' || v === 'yes') return true
    if (v === 'false' || v === '0' || v === 'no' || v === '') return false
  }
  return false
}

/**
 * Accept JSON object or JSON string.
 * - missing / empty → null (shop defaults on desk)
 * - malformed JSON / non-object → 400
 * - object with bad fields → coerce to safe defaults
 */
export function parsePublicPrintOptions(
  raw: unknown
): PublicPrintOptions | null {
  if (raw == null) return null
  if (typeof raw === 'string' && !raw.trim()) return null

  let value: unknown = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw.trim())
    } catch {
      throw new PrintOptionsParseError('printOptions 不是合法 JSON')
    }
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new PrintOptionsParseError('printOptions 必须是对象')
  }

  const obj = value as Record<string, unknown>

  const color: PublicPrintOptions['color'] =
    obj.color === 'color' ? 'color' : 'bw'

  const paperSize: PublicPrintOptions['paperSize'] =
    obj.paperSize === 'A3' ? 'A3' : 'A4'

  const duplex = parseDuplex(obj.duplex)

  const copiesRaw = obj.copies
  const copiesNum =
    typeof copiesRaw === 'number'
      ? copiesRaw
      : typeof copiesRaw === 'string'
        ? Number(copiesRaw)
        : NaN
  const copies = Number.isFinite(copiesNum)
    ? Math.min(99, Math.max(1, Math.floor(copiesNum)))
    : 1

  const chatMeta = parseChatTextMeta(obj.chatMeta)

  return chatMeta ? { color, paperSize, duplex, copies, chatMeta } : { color, paperSize, duplex, copies }
}

function parseChatTextMeta(raw: unknown): ChatTextJobMeta | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const o = raw as Record<string, unknown>
  if (o.sourceKind !== 'chatText') return undefined
  const countRaw = o.chatBubbleCount
  const countNum =
    typeof countRaw === 'number'
      ? countRaw
      : typeof countRaw === 'string'
        ? Number(countRaw)
        : NaN
  const chatBubbleCount = Number.isFinite(countNum)
    ? Math.min(99, Math.max(1, Math.floor(countNum)))
    : 1
  const previewRaw = o.chatPreview
  if (!Array.isArray(previewRaw)) {
    return { sourceKind: 'chatText', chatBubbleCount, chatPreview: [] }
  }
  const chatPreview: ChatTextPreviewLine[] = []
  for (const line of previewRaw.slice(0, 30)) {
    if (!line || typeof line !== 'object' || Array.isArray(line)) continue
    const row = line as Record<string, unknown>
    const nickName =
      typeof row.nickName === 'string' ? row.nickName.trim().slice(0, 64) : ''
    const text =
      typeof row.text === 'string' ? row.text.slice(0, 500) : ''
    const at = typeof row.at === 'string' ? row.at.slice(0, 40) : ''
    if (!text) continue
    chatPreview.push({
      nickName: nickName || '顾客',
      text,
      at
    })
  }
  return { sourceKind: 'chatText', chatBubbleCount, chatPreview }
}
