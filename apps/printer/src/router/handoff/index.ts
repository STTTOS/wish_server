import router from '../instance'
import { apiPrefix } from '../../config'
import response from '../../utils/response'
import combinePath from '../../utils/combinePath'
import { HTTP_STATUS } from '../../constants/httpStatus'
import {
  completeDeskHandoffUpload,
  issueDeskHandoffUpload,
  issuePublicHandoffDownload,
  listPublicHandoffFiles
} from './services/handoffFacade'
import { isWechatMiniConfigured } from '../../services/wechatMini'
import {
  extractUploadToken,
  verifyUploadToken
} from '../../utils/uploadToken'

const publicApi = combinePath(apiPrefix)('/public')
const handoffApi = combinePath(apiPrefix)('/handoff')

function errorStatus(error: unknown, fallback: number) {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = Number((error as { status: number }).status)
    if (Number.isFinite(status) && status >= 400) return status
  }
  return fallback
}

function resolveShopCode(body: Record<string, unknown>, query: Record<string, unknown>) {
  return (
    (typeof body.shopCode === 'string' && body.shopCode) ||
    (typeof body.shop === 'string' && body.shop) ||
    (typeof query.shop === 'string' && query.shop) ||
    (typeof query.shopCode === 'string' && query.shopCode) ||
    ''
  )
}

function requirePublicUploadAuth(
  ctx: { get: (name: string) => string; request: { body?: unknown }; query: Record<string, unknown> },
  shopCode: string
) {
  if (!isWechatMiniConfigured()) {
    throw Object.assign(new Error('服务未配置微信小程序凭证'), { status: 503 })
  }

  const body = (ctx.request.body || {}) as { uploadToken?: unknown }
  const rawToken = extractUploadToken({
    authorization: ctx.get('authorization'),
    uploadTokenHeader: ctx.get('x-upload-token'),
    formToken: body.uploadToken
  })
  if (!rawToken) {
    throw Object.assign(new Error('缺少上传凭证'), { status: 401 })
  }

  const claims = verifyUploadToken(rawToken)
  if (claims.shopCode !== shopCode.trim()) {
    throw Object.assign(new Error('上传凭证与店铺不匹配'), { status: 403 })
  }
  return claims
}

/** 桌面端：签发店员下发文件的 COS STS */
router.post(handoffApi('/cos-sts'), async (ctx) => {
  const current = ctx.state.user
  if (!current) {
    response.error(ctx, HTTP_STATUS.UNAUTHORIZED, '身份凭证无效, 请重新登陆')
    return
  }

  const body = (ctx.request.body || {}) as {
    fileName?: unknown
    originalName?: unknown
    size?: unknown
  }

  try {
    const issued = await issueDeskHandoffUpload({
      shopCode: current.shopCode,
      fileName: body.fileName ?? body.originalName,
      size: body.size
    })
    response.success(ctx, issued, 'ok')
  } catch (error) {
    response.error(
      ctx,
      errorStatus(error, HTTP_STATUS.INTERNAL_SERVER_ERROR),
      error instanceof Error ? error.message : '获取 COS 临时密钥失败'
    )
  }
})

/** 桌面端：直传完成后登记 */
router.post(handoffApi('/complete'), async (ctx) => {
  const current = ctx.state.user
  if (!current) {
    response.error(ctx, HTTP_STATUS.UNAUTHORIZED, '身份凭证无效, 请重新登陆')
    return
  }

  const body = (ctx.request.body || {}) as {
    cosKey?: unknown
    fileName?: unknown
    originalName?: unknown
  }

  try {
    const presented = await completeDeskHandoffUpload({
      shopCode: current.shopCode,
      cosKey: body.cosKey,
      fileName: body.fileName,
      originalName: body.originalName
    })
    response.success(ctx, presented, '已发给顾客')
  } catch (error) {
    response.error(
      ctx,
      errorStatus(error, HTTP_STATUS.INTERNAL_SERVER_ERROR),
      error instanceof Error ? error.message : '登记失败'
    )
  }
})

/** 小程序：校验仍在 5 分钟窗内后签发短效 COS 下载链接（非永久公链） */
router.get(publicApi('/handoff-download'), async (ctx) => {
  const shopCode = resolveShopCode(
    (ctx.request.body || {}) as Record<string, unknown>,
    ctx.query as Record<string, unknown>
  )
  const query = ctx.query as Record<string, unknown>
  const fileId = query.id ?? query.fileId

  try {
    requirePublicUploadAuth(ctx, shopCode)
    const payload = await issuePublicHandoffDownload({
      shopCodeRaw: shopCode,
      fileId
    })
    response.success(ctx, payload)
  } catch (error) {
    response.error(
      ctx,
      errorStatus(error, HTTP_STATUS.INTERNAL_SERVER_ERROR),
      error instanceof Error ? error.message : '获取下载链接失败'
    )
  }
})

/** 小程序：近时间窗内店员下发文件列表 */
router.get(publicApi('/handoff-files'), async (ctx) => {
  const shopCode = resolveShopCode(
    (ctx.request.body || {}) as Record<string, unknown>,
    ctx.query as Record<string, unknown>
  )

  try {
    requirePublicUploadAuth(ctx, shopCode)
    const rows = await listPublicHandoffFiles(shopCode)
    response.success(ctx, rows)
  } catch (error) {
    response.error(
      ctx,
      errorStatus(error, HTTP_STATUS.INTERNAL_SERVER_ERROR),
      error instanceof Error ? error.message : '获取文件列表失败'
    )
  }
})