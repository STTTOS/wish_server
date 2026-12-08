import type { Player } from 'texas-poker-core'

import { type SquidFishMap } from './bloodBattle'

/**
 * 血战鱿鱼轮结（ledger-only）：不改桌上 `balance` / `pl.wager`，亦不搬筹码；恒返回空 Map。
 * 理想罚金由编排层写入账本字段（`squidSettlePaid` / `squidSettleReceived`），
 * 再经 `squidReportingWagerGap` 折进 `PlayerMatchRecord.wager`（总览总输赢）。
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
