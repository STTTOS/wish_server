import type { Player } from 'texas-poker-core'

import { type SquidFishMap } from './bloodBattle'

/**
 * 血战鱿鱼轮结：不在牌桌扣发 `balance`，亦不在桌上搬筹码。
 * 理想罚金仅写入鱿鱼收益账本（`squidSettlePaid` / `squidSettleReceived`），
 * 并通过 `squidReportingWagerGap` 计入 `PlayerMatchRecord.wager`（总输赢）。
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
  void params
  return {
    paidByUserId: new Map(),
    receivedByUserId: new Map()
  }
}
