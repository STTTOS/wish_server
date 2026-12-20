import { shopHandoffFile } from '../models'

export const shopHandoffRepository = {
  create(data: {
    shopCode: string
    originalName: string
    cosKey: string
    cosUrl: string
    mime?: string | null
    size: number
  }) {
    return shopHandoffFile.create({
      data: {
        shopCode: data.shopCode,
        originalName: data.originalName,
        cosKey: data.cosKey,
        cosUrl: data.cosUrl,
        size: data.size,
        mime: data.mime ?? null
      }
    })
  },

  listRecentByShop(shopCode: string, since: Date) {
    return shopHandoffFile.findMany({
      where: {
        shopCode,
        deletedAt: null,
        createdAt: { gte: since }
      },
      orderBy: { createdAt: 'desc' }
    })
  },

  findByIdForShop(id: string, shopCode: string) {
    return shopHandoffFile.findFirst({
      where: {
        id,
        shopCode,
        deletedAt: null
      }
    })
  },

  /** 超过下发时间窗、COS 尚未清除（deletedAt 为空即待清理） */
  listExpiredForCleanup(before: Date, take = 500) {
    return shopHandoffFile.findMany({
      where: {
        createdAt: { lt: before },
        deletedAt: null,
        cosKey: { not: '' }
      },
      select: { id: true, cosKey: true },
      take,
      orderBy: { createdAt: 'asc' }
    })
  },

  markCosPurged(ids: string[]) {
    if (ids.length === 0) return Promise.resolve({ count: 0 })
    return shopHandoffFile.updateMany({
      where: { id: { in: ids } },
      data: { deletedAt: new Date() }
    })
  }
}