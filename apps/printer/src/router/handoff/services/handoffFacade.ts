import { extname, basename } from 'path'
import { v4 as uuidv4 } from 'uuid'
import dayjs from 'dayjs'

import {
  COS_PUBLIC_BASE_URL,
  HANDOFF_COS_PREFIX,
  HANDOFF_DOWNLOAD_SIGN_TTL_SECONDS,
  HANDOFF_LIST_WINDOW_MS,
  UPLOAD_MAX_FILE_SIZE_MB
} from '../../../config'
import { getCosUploadClient } from '../../../services/cosUpload'
import { issueHandoffUploadSts } from '../../../services/cosHandoffSts'
import { shopHandoffRepository } from '../../../repositories/shopHandoffRepository'
import { userRepository } from '../../../repositories/userRepository'
import {
  guessMime,
  resolveOriginalName,
  sanitizeFileName
} from '../../files/services/uploadFacade'

const SHOP_CODE_RE = /^[a-zA-Z0-9_-]{1,64}$/

const HANDOFF_ALLOWED_EXT = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.cdr',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.bmp',
  '.tif',
  '.tiff'
])

const MAX_BYTES = UPLOAD_MAX_FILE_SIZE_MB * 1024 * 1024

export type PresentedHandoffListItem = {
  id: string
  shopCode: string
  originalName: string
  size: number
  mime: string | null
  createdAt: string
  /** 超过该时间后列表与下载均不可用（ISO） */
  expiresAt: string
}

export type PresentedHandoffDownload = {
  downloadUrl: string
  originalName: string
  size: number
  mime: string | null
  expiresIn: number
}

function cosPublicDomain(): string | undefined {
  try {
    return new URL(COS_PUBLIC_BASE_URL).host
  } catch {
    return undefined
  }
}

function publicDownloadUrl(cosKey: string): string {
  const base = COS_PUBLIC_BASE_URL.replace(/\/$/, '')
  const key = cosKey.replace(/^\/+/, '')
  return `${base}/${key}`
}

function assertWithinHandoffWindow(createdAt: Date) {
  const ageMs = Date.now() - createdAt.getTime()
  if (ageMs > HANDOFF_LIST_WINDOW_MS) {
    throw Object.assign(new Error('文件已过期，请让店员重新发送'), {
      status: 410
    })
  }
}

async function assertShop(shopCodeRaw: string) {
  const shopCode = shopCodeRaw.trim()
  if (!shopCode) {
    throw Object.assign(new Error('shopCode 不能为空'), { status: 400 })
  }
  if (!SHOP_CODE_RE.test(shopCode)) {
    throw Object.assign(new Error('shopCode 非法'), { status: 400 })
  }
  if (!(await userRepository.existsByShopCode(shopCode))) {
    throw Object.assign(new Error('店铺不存在或未开通'), { status: 403 })
  }
  return shopCode
}

function assertHandoffExt(originalName: string) {
  const ext = extname(originalName).toLowerCase()
  if (!HANDOFF_ALLOWED_EXT.has(ext)) {
    throw Object.assign(new Error('不支持的文件类型'), { status: 400 })
  }
  return { ext, mime: guessMime(ext) }
}

function assertFileMeta(input: { originalName: string; size: number }) {
  const { mime } = assertHandoffExt(input.originalName)
  if (!Number.isFinite(input.size) || input.size <= 0) {
    throw Object.assign(new Error('文件大小无效'), { status: 400 })
  }
  if (input.size > MAX_BYTES) {
    throw Object.assign(
      new Error(`文件超过 ${UPLOAD_MAX_FILE_SIZE_MB}MB`),
      { status: 400 }
    )
  }
  return { mime }
}

function mintHandoffCosKey(shopCode: string, originalName: string) {
  const safeName = sanitizeFileName(basename(originalName))
  const objectName = `${uuidv4()}-${safeName}`
  const prefix = `${HANDOFF_COS_PREFIX}/${shopCode}/${dayjs().format('YYYY/MM')}`
  return `${prefix}/${objectName}`.replace(/\\/g, '/')
}

function presentListRow(row: {
  id: string
  shopCode: string
  originalName: string
  size: number
  mime: string | null
  createdAt: Date
}): PresentedHandoffListItem {
  return {
    id: row.id,
    shopCode: row.shopCode,
    originalName: row.originalName,
    size: row.size,
    mime: row.mime,
    createdAt: row.createdAt.toISOString(),
    expiresAt: new Date(
      row.createdAt.getTime() + HANDOFF_LIST_WINDOW_MS
    ).toISOString()
  }
}

export async function issueDeskHandoffUpload(input: {
  shopCode: string
  fileName: unknown
  size: unknown
}) {
  const shopCode = await assertShop(input.shopCode)
  const originalName = resolveOriginalName(input.fileName, null)
  const size =
    typeof input.size === 'number'
      ? input.size
      : typeof input.size === 'string'
        ? Number(input.size)
        : NaN
  const { mime } = assertFileMeta({ originalName, size })
  const cosKey = mintHandoffCosKey(shopCode, originalName)
  const sts = await issueHandoffUploadSts({ shopCode, cosKey })

  const cos = getCosUploadClient()
  const cosUrl = publicDownloadUrl(cosKey)

  return {
    ...sts,
    originalName,
    mime,
    size,
    shopCode,
    cosUrl
  }
}

export async function completeDeskHandoffUpload(input: {
  shopCode: string
  cosKey: unknown
  originalName?: unknown
  fileName?: unknown
}) {
  const shopCode = await assertShop(input.shopCode)
  const cosKey =
    typeof input.cosKey === 'string' ? input.cosKey.replace(/^\/+/, '').trim() : ''
  if (!cosKey) {
    throw Object.assign(new Error('cosKey 不能为空'), { status: 400 })
  }

  const expectedPrefix = `${HANDOFF_COS_PREFIX}/${shopCode}/`
  if (!cosKey.startsWith(expectedPrefix)) {
    throw Object.assign(new Error('cosKey 与店铺不匹配'), { status: 403 })
  }

  const originalName = resolveOriginalName(
    input.fileName ?? input.originalName,
    basename(cosKey)
  )
  const { mime } = assertHandoffExt(originalName)

  const cos = getCosUploadClient()
  let head: { size: number; contentType: string }
  try {
    head = await cos.headObject(cosKey)
  } catch {
    throw Object.assign(new Error('COS 上未找到已上传文件'), { status: 400 })
  }

  if (!head.size || head.size <= 0) {
    throw Object.assign(new Error('空文件'), { status: 400 })
  }
  if (head.size > MAX_BYTES) {
    throw Object.assign(
      new Error(`文件超过 ${UPLOAD_MAX_FILE_SIZE_MB}MB`),
      { status: 400 }
    )
  }

  const cosUrl = publicDownloadUrl(cosKey)

  const row = await shopHandoffRepository.create({
    shopCode,
    originalName,
    cosKey,
    cosUrl,
    mime: mime || head.contentType || 'application/octet-stream',
    size: head.size
  })

  return presentListRow(row)
}

export async function listPublicHandoffFiles(shopCodeRaw: string) {
  const shopCode = await assertShop(shopCodeRaw)
  const since = new Date(Date.now() - HANDOFF_LIST_WINDOW_MS)
  const rows = await shopHandoffRepository.listRecentByShop(shopCode, since)
  return rows.map(presentListRow)
}

export async function issuePublicHandoffDownload(input: {
  shopCodeRaw: string
  fileId: unknown
}): Promise<PresentedHandoffDownload> {
  const shopCode = await assertShop(input.shopCodeRaw)
  const fileId =
    typeof input.fileId === 'string' ? input.fileId.trim() : ''
  if (!fileId) {
    throw Object.assign(new Error('缺少文件 id'), { status: 400 })
  }

  const row = await shopHandoffRepository.findByIdForShop(fileId, shopCode)
  if (!row) {
    throw Object.assign(new Error('文件不存在或已失效'), { status: 404 })
  }

  assertWithinHandoffWindow(row.createdAt)

  const cos = getCosUploadClient()
  const downloadUrl = await cos.getPresignedObjectUrl(
    row.cosKey,
    HANDOFF_DOWNLOAD_SIGN_TTL_SECONDS,
    { domain: cosPublicDomain() }
  )

  return {
    downloadUrl,
    originalName: row.originalName,
    size: row.size,
    mime: row.mime,
    expiresIn: HANDOFF_DOWNLOAD_SIGN_TTL_SECONDS
  }
}