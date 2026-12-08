import type { SquidFishMap } from './bloodBattle'

import { squidReceivableFromOneLoser } from './bloodBattle'

/** 轮结报表：桌上无法扣款的参与者（观战 hang / 已离环）仍按账本记应付，并把对应金额记入持鱼者收益。 */
/** 报表用 wager 需补入账本与桌上实收之差（避免与 pl.wager 里已含的筹码重复累计）。 */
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
