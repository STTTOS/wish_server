import type { Player } from 'texas-poker-core'

import {
  type SquidFishMap,
  squidReceivableFromOneLoser,
  computeSquidBloodBattleLedger
} from './bloodBattle'

/**
 * 血战鱿鱼轮结：按理想账本从桌上筹码扣款/入账（余额不足时裁剪实付）。
 * 与 27o 类似：调整 `balance` 与 `wager`。
 */
export function applySquidSettlementOnTable(params: {
  seatedPlayers: Player[]
  participantUserIds: readonly number[]
  fishByUserId: SquidFishMap
  penaltyBb: number
  bigBlind: number
}): {
  paidByUserId: Map<number, number>
  receivedByUserId: Map<number, number>
} {
  const paidByUserId = new Map<number, number>()
  const receivedByUserId = new Map<number, number>()

  const ideal = computeSquidBloodBattleLedger({
    participantUserIds: params.participantUserIds,
    fishByUserId: params.fishByUserId,
    penaltyBb: params.penaltyBb,
    bigBlind: params.bigBlind
  })
  if (ideal.paidByUserId.size === 0) {
    return { paidByUserId, receivedByUserId }
  }

  const playerById = new Map(
    params.seatedPlayers.map((pl) => [pl.getUserInfo().id, pl] as const)
  )

  const holders = [...params.participantUserIds]
    .map((id) => ({
      userId: id,
      fish: Math.max(0, Math.floor(params.fishByUserId[id] ?? 0))
    }))
    .filter((h) => h.fish > 0)
    .sort((a, b) => a.userId - b.userId)

  for (const [loserId, idealPaid] of ideal.paidByUserId) {
    if (idealPaid <= 0) continue
    const loser = playerById.get(loserId)
    let remaining = Math.min(
      Math.max(0, Math.floor(loser?.balance ?? 0)),
      idealPaid
    )
    if (remaining <= 0) continue

    let loserActuallyPaid = 0
    for (const h of holders) {
      if (remaining <= 0) break
      const due = squidReceivableFromOneLoser({
        holderFishCount: h.fish,
        penaltyBb: params.penaltyBb,
        bigBlind: params.bigBlind
      })
      if (due <= 0) continue
      const pay = Math.min(remaining, due)
      const holder = playerById.get(h.userId)
      if (holder) {
        holder.balance += pay
        holder.wager += pay
      }
      receivedByUserId.set(
        h.userId,
        (receivedByUserId.get(h.userId) ?? 0) + pay
      )
      loserActuallyPaid += pay
      remaining -= pay
    }

    if (loser && loserActuallyPaid > 0) {
      loser.balance -= loserActuallyPaid
      loser.wager -= loserActuallyPaid
      paidByUserId.set(loserId, loserActuallyPaid)
    }
  }

  return { paidByUserId, receivedByUserId }
}
