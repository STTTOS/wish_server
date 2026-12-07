/**
 * Web 管理端：全员邮件群发（仅管理员）
 */
import type { Prisma } from '@prisma/texas-client'

import dayjs from 'dayjs'
import { v4 as uuidv4 } from 'uuid'

import router from './instance'
import { apiPrefixWeb } from '../config'
import response from '../utils/response'
import { assertWebAdmin } from './webAuth'
import combinePath from '../utils/combinePath'
import { HTTP_STATUS } from '../constants/httpStatus'
import prisma, { user, userMail, itemDefinition } from '../models'

const mailOpsWebApi = combinePath(apiPrefixWeb)('/mail-ops')

const BROADCAST_BIZ_TYPE = 'admin_broadcast'
const MAIL_ATTACHABLE_ITEM_CODES = new Set(['rename_card'])
const BROADCAST_USER_BATCH = 40

type MailAttachmentInput = {
  itemCode?: string
  quantity?: number
  assetType?: string | null
  assetKey?: string | null
}

function parseMailAttachments(raw: unknown): MailAttachmentInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return []
  const out: MailAttachmentInput[] = []
  for (const row of raw) {
    if (row == null || typeof row !== 'object' || Array.isArray(row))
      return null
    const itemCode =
      typeof (row as MailAttachmentInput).itemCode === 'string'
        ? (row as MailAttachmentInput).itemCode!.trim()
        : ''
    if (!itemCode || !MAIL_ATTACHABLE_ITEM_CODES.has(itemCode)) return null
    const quantity = Number((row as MailAttachmentInput).quantity)
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 9999)
      return null
    out.push({
      itemCode,
      quantity: Math.floor(quantity),
      assetType:
        (row as MailAttachmentInput).assetType != null
          ? String((row as MailAttachmentInput).assetType)
          : 'item',
      assetKey:
        (row as MailAttachmentInput).assetKey != null
          ? String((row as MailAttachmentInput).assetKey)
          : itemCode
    })
  }
  return out
}

function parseDateField(value: unknown): Date | null {
  if (value == null || value === '') return null
  const d = dayjs(value as string | number | Date)
  if (!d.isValid()) return null
  return d.toDate()
}

router.post(mailOpsWebApi('/item-options'), async (ctx) => {
  if ((await assertWebAdmin(ctx)) == null) return

  const rows = await itemDefinition.findMany({
    where: {
      isActive: true,
      code: { in: [...MAIL_ATTACHABLE_ITEM_CODES] }
    },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      kind: true,
      stackable: true,
      config: true,
      sortOrder: true,
      isActive: true
    }
  })

  response.success(ctx, { list: rows })
})

router.post(mailOpsWebApi('/audience-stats'), async (ctx) => {
  if ((await assertWebAdmin(ctx)) == null) return

  const { includeDeleted } = (ctx.request.body ?? {}) as {
    includeDeleted?: boolean
  }

  const where: Prisma.UserWhereInput = includeDeleted ? {} : { deletedAt: null }
  const total = await user.count({ where })

  response.success(ctx, { total })
})

router.post(mailOpsWebApi('/broadcast'), async (ctx) => {
  if ((await assertWebAdmin(ctx)) == null) return

  const body = (ctx.request.body ?? {}) as Record<string, unknown>
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const summary = typeof body.summary === 'string' ? body.summary.trim() : ''
  const mailBody = typeof body.body === 'string' ? body.body.trim() : ''
  const bizRefId =
    typeof body.bizRefId === 'string' && body.bizRefId.trim() !== ''
      ? body.bizRefId.trim()
      : uuidv4()
  const bizType =
    typeof body.bizType === 'string' && body.bizType.trim() !== ''
      ? body.bizType.trim()
      : BROADCAST_BIZ_TYPE
  const includeDeleted = Boolean(body.includeDeleted)

  if (!title || title.length > 120) {
    response.error(ctx, HTTP_STATUS.BAD_REQUEST, '标题必填且不超过 120 字')
    return
  }
  if (!summary || summary.length > 300) {
    response.error(ctx, HTTP_STATUS.BAD_REQUEST, '摘要必填且不超过 300 字')
    return
  }
  if (!mailBody) {
    response.error(ctx, HTTP_STATUS.BAD_REQUEST, '正文不能为空')
    return
  }
  if (bizRefId.length > 128 || bizType.length > 64) {
    response.error(ctx, HTTP_STATUS.BAD_REQUEST, '业务标识过长')
    return
  }

  const attachments = parseMailAttachments(body.attachments)
  if (attachments == null) {
    response.error(
      ctx,
      HTTP_STATUS.BAD_REQUEST,
      '附件格式异常：当前仅支持改名卡（rename_card）'
    )
    return
  }

  const claimableAt = parseDateField(body.claimableAt) ?? new Date()
  const expireAt = parseDateField(body.expireAt)
  if (!expireAt) {
    response.error(ctx, HTTP_STATUS.BAD_REQUEST, '请填写有效的过期时间')
    return
  }
  if (expireAt.getTime() <= claimableAt.getTime()) {
    response.error(ctx, HTTP_STATUS.BAD_REQUEST, '过期时间须晚于可领取时间')
    return
  }

  const userWhere: Prisma.UserWhereInput = includeDeleted
    ? {}
    : { deletedAt: null }
  const targetIds = (
    await user.findMany({
      where: userWhere,
      select: { id: true }
    })
  ).map((r) => r.id)

  if (targetIds.length === 0) {
    response.success(ctx, {
      created: 0,
      skipped: 0,
      totalEligible: 0,
      bizRefId
    })
    return
  }

  const existing = await userMail.findMany({
    where: {
      bizType,
      bizRefId,
      userId: { in: targetIds }
    },
    select: { userId: true }
  })
  const alreadySent = new Set(existing.map((r) => r.userId))
  const pendingIds = targetIds.filter((id) => !alreadySent.has(id))

  let created = 0
  for (let i = 0; i < pendingIds.length; i += BROADCAST_USER_BATCH) {
    const batch = pendingIds.slice(i, i + BROADCAST_USER_BATCH)
    await prisma.$transaction(
      batch.map((userId) =>
        userMail.create({
          data: {
            userId,
            title,
            summary,
            body: mailBody,
            status: 'unclaimed',
            bizType,
            bizRefId,
            claimableAt,
            expireAt,
            attachments:
              attachments.length > 0
                ? {
                    create: attachments.map((a) => ({
                      itemCode: a.itemCode!,
                      quantity: a.quantity!,
                      assetType: a.assetType ?? 'item',
                      assetKey: a.assetKey ?? a.itemCode!
                    }))
                  }
                : undefined
          }
        })
      )
    )
    created += batch.length
  }

  response.success(ctx, {
    created,
    skipped: alreadySent.size,
    totalEligible: targetIds.length,
    bizRefId,
    bizType
  })
})
