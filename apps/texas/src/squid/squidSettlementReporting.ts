import type { SquidFishMap } from './bloodBattle'

import { squidReceivableFromOneLoser } from './bloodBattle'

/**
 * 将理想鱿鱼净额折进 `PlayerMatchRecord.wager` 时的补差。
 * ledger-only 后桌上不再实扣，`chipPaid`/`chipReceived` 恒为空 → 返回值即完整理想净额（recv − paid）。
 * 保留 chip 参数仅为兼容旧差分接口，避免与「若桌上曾写入 pl.wager」的路径重复累计。
 */
export function squidReportingWagerGap(params: {
  userId: number
  reportingPaid: ReadonlyMap<number, number>
  reportingReceived: ReadonlyMap<number, number>
  chipPaid: ReadonlyMap<number, number>
  chipReceived: ReadonlyMap<number, number>
}): number {
  const reporting =
    (params.reportingReceived.get(params.userId) ?? 0) -
    (params.reportingPaid.get(params.userId) ?? 0)
  const chip =
    (params.chipReceived.get(params.userId) ?? 0) -
    (params.chipPaid.get(params.userId) ?? 0)
  return reporting - chip
}

/**
 * 旧路径：把「未在桌上结算」的输家应付补进报表 Map。
 * 现理想账本已由 `computeSquidBloodBattleLedger` 覆盖全员，生产路径不再调用；保留供单测。
 */
export function addOffTableSquidToReportingMaps(params: {
  participantUserIds: readonly number[]
  fishByUserId: SquidFishMap
  penaltyBb: number
  bigBlind: number
  resolvedPlayerUserIds: ReadonlySet<number>
  idealPaidByUserId: ReadonlyMap<number, number>
  squidSettlePaid: Map<number, number>
  squidSettleReceived: Map<number, number>
}): void {
  const holders = [...params.participantUserIds]
    .map((userId) => ({
      userId,
      fish: Math.max(0, Math.floor(params.fishByUserId[userId] ?? 0))
    }))
    .filter((h) => h.fish > 0)
    .sort((a, b) => a.userId - b.userId)

  for (const [loserId, idealPaid] of params.idealPaidByUserId) {
    if (idealPaid <= 0) continue
    if (params.resolvedPlayerUserIds.has(loserId)) continue

    params.squidSettlePaid.set(loserId, idealPaid)
    let remaining = idealPaid
    for (const h of holders) {
      if (remaining <= 0) break
      const due = squidReceivableFromOneLoser({
        holderFishCount: h.fish,
        penaltyBb: params.penaltyBb,
        bigBlind: params.bigBlind
      })
      if (due <= 0) continue
      const pay = Math.min(remaining, due)
      params.squidSettleReceived.set(
        h.userId,
        (params.squidSettleReceived.get(h.userId) ?? 0) + pay
      )
      remaining -= pay
    }
  }
}
