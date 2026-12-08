import type { WsMatchOverview } from '@wishufree/texas-ws-contract'

import prisma from '../../../models'
import {
  normalizeIntegerZeroSum,
  buildBillListFromNetByUser
} from './matchBillList'

type UserAgg = {
  wagerSum: number
  totalBetSum: number
  matchCount: number
  chipTopUpCount: number
  chipTopUpAmount: number
  squidReceivedSum: number
  squidPaidSum: number
}

/**
 * 房间内对局总览：含曾参与本房任意一手或有过局间补码的用户（含已退房间成员）。
 *
 * `wagerList.totalWager`：本房 `PlayerMatchRecord.wager` 按人累加（零和），再取整归零；
 * 鱿鱼轮结罚金不扣桌上 balance，理想账本经 `squidReportingWagerGap` 补进 `wager`，故总输赢已含鱿鱼，可据此清账。
 * `totalSquidNet` 仅作鱿鱼维度拆分展示，勿与 `totalWager` 相加。
 * `billList` 由 `totalWager` 净额生成。补码字段仅作展示。
 */
export async function fetchMatchOverviewForRoom(
  roomId: number
): Promise<WsMatchOverview> {
  // 按人累计本房 wager / 总下注 / 手数、补码次数与金额
  const [wagerGroups, topUpGroups] = await Promise.all([
    prisma.playerMatchRecord.groupBy({
      by: ['userId'],
      where: { match: { roomId } },
      _sum: {
        wager: true,
        totalBetAmount: true,
        squidSettlePaid: true,
        squidSettleReceived: true
      },
      _count: { _all: true }
    }),
    prisma.roomChipTopUp.groupBy({
      by: ['userId'],
      where: { roomId },
      _sum: { amount: true },
      _count: { _all: true }
    })
  ])

  const byUser = new Map<number, UserAgg>()

  for (const row of wagerGroups) {
    const w = row._sum.wager
    let wagerSum = 0
    if (w != null && !Number.isNaN(Number(w))) {
      wagerSum = Number(w)
    }
    const bet = row._sum.totalBetAmount
    let totalBetSum = 0
    if (bet != null && !Number.isNaN(Number(bet))) {
      totalBetSum = Number(bet)
    }
    byUser.set(row.userId, {
      wagerSum,
      totalBetSum,
      matchCount: row._count._all,
      chipTopUpCount: 0,
      chipTopUpAmount: 0,
      squidPaidSum: Number(row._sum.squidSettlePaid ?? 0),
      squidReceivedSum: Number(row._sum.squidSettleReceived ?? 0)
    })
  }

  for (const row of topUpGroups) {
    const prev = byUser.get(row.userId) ?? {
      wagerSum: 0,
      totalBetSum: 0,
      matchCount: 0,
      chipTopUpCount: 0,
      chipTopUpAmount: 0,
      squidPaidSum: 0,
      squidReceivedSum: 0
    }
    prev.chipTopUpCount = row._count._all
    prev.chipTopUpAmount = row._sum.amount ?? 0
    byUser.set(row.userId, prev)
  }

  const userIds = Array.from(byUser.keys())
  const users =
    userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            avatarKey: true,
            pokerBackgroundKey: true
          }
        })
      : []
  const profileByUserId = new Map(users.map((u) => [u.id, u]))

  const floatPositions = Array.from(byUser.entries()).map(([userId, v]) => ({
    userId,
    net: v.wagerSum
  }))

  // 取整并修正舍入误差，保证全房净额之和为 0，再清账
  const normalized = normalizeIntegerZeroSum(floatPositions)

  const wagerList = normalized
    .map((n) => {
      const extra = byUser.get(n.userId)!
      const avgBetAmount =
        extra.matchCount > 0 ? extra.totalBetSum / extra.matchCount : 0
      const squidNet = extra.squidReceivedSum - extra.squidPaidSum
      return {
        userId: n.userId,
        totalWager: n.net,
        matchCount: extra.matchCount,
        avgBetAmount,
        chipTopUpCount: extra.chipTopUpCount,
        chipTopUpAmount: extra.chipTopUpAmount,
        ...(squidNet !== 0 ? { totalSquidNet: squidNet } : { totalSquidNet: 0 })
      }
    })
    .sort((a, b) => {
      const dw = b.totalWager - a.totalWager
      if (dw !== 0) return dw
      return a.userId - b.userId
    })

  const billList = buildBillListFromNetByUser(normalized)
  const playerProfiles = userIds
    .map((userId) => {
      const profile = profileByUserId.get(userId)
      return {
        userId,
        name: profile?.name ?? `玩家${userId}`,
        avatarUrl: profile?.avatarUrl ?? null,
        avatarKey: profile?.avatarKey ?? 'cartoon/default',
        pokerBackgroundKey: profile?.pokerBackgroundKey ?? 'default'
      }
    })
    .sort((a, b) => a.userId - b.userId)

  return { wagerList, billList, playerProfiles }
}
