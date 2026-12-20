export const port = process.env.SERVER_PORT || '7503'

export const apiPrefix = '/api'

export const timeFormat = 'YYYY-MM-DD HH:mm:ss'

export const cacheTime = 30 * 24 * 60 * 60

export const tokenValidatedTime = 30 * 24 * 60 * 60

/** COS 打印中转前缀 */
export const PRINTING_COS_PREFIX = 'printing'

/** 店员 → 顾客下发文件 COS 前缀 */
export const HANDOFF_COS_PREFIX = 'handoff'

/** 顾客端列出可下载的下发文件时间窗（毫秒） */
export const HANDOFF_LIST_WINDOW_MS = 5 * 60 * 1000

/** 顾客单次下载签名 URL 有效期（秒） */
export const HANDOFF_DOWNLOAD_SIGN_TTL_SECONDS = Number(
  process.env.HANDOFF_DOWNLOAD_SIGN_TTL_SECONDS || 300
)

/** 小程序 downloadFile 合法域名（与桶自定义域一致） */
export const COS_PUBLIC_BASE_URL =
  process.env.COS_PUBLIC_BASE_URL || 'https://cos.wishufree.com'

/** 临时文件保留天数 */
export const PRINT_FILE_RETENTION_DAYS = Number(
  process.env.PRINT_FILE_RETENTION_DAYS || 3
)

/** 上传单文件上限（MB） */
export const UPLOAD_MAX_FILE_SIZE_MB = 200

/** 小程序上传凭证有效期（秒），默认 30 分钟 */
export const UPLOAD_TOKEN_TTL_SECONDS = Number(
  process.env.UPLOAD_TOKEN_TTL_SECONDS || 30 * 60
)

/** 公共上传限流：每 IP 每分钟次数（批量多选需高于默认防刷阈值） */
export const PUBLIC_UPLOAD_RATE_MAX = Number(
  process.env.PUBLIC_UPLOAD_RATE_MAX || 200
)

/** 公共上传凭证限流：每 IP 每分钟次数 */
export const PUBLIC_UPLOAD_TOKEN_RATE_MAX = Number(
  process.env.PUBLIC_UPLOAD_TOKEN_RATE_MAX || 60
)
