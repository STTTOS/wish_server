import type { Player } from 'texas-poker-core'
import type { TexasDomainEvent } from 'texas-poker-core'

import { applySquidSettlementOnTable } from './applySquidSettlementOnTable'
import {
  isEligibleForSquidFishAward,
  shouldEndSquidBloodBattleRound
} from './bloodBattle'
import {
  winnerShowedAtShowdownForSquid,
  resolveSoloMainPotWinnerForSquid
} from './resolveSquidMainPotWinner'
import {
  awardSquidFish,
  getRoomSquidRound,
  clearRoomSquidRound,
  type RoomSquidRoundState
} from './roomSquidRuntime'

type HandEndedPayload = Extract<
  TexasDomainEvent,
  { type: 'HandEnded' }
>['payload']

export type SquidHandEndEffects = {
  squidSettlePaid: Map<number, number>
  squidSettleReceived: Map<number, number>
  roundEnded: boolean
  fishAwardedUserId: number | null
  /** 轮结清零前的快照，供 WS 弹层 */
  roundEndedSnapshot: RoomSquidRoundState | null
}

const emptyMaps = (): SquidHandEndEffects => ({
  squidSettlePaid: new Map(),
  squidSettleReceived: new Map(),
  roundEnded: false,
  fishAwardedUserId: null,
  roundEndedSnapshot: null
})

/**
 * 一手扑克结束后：在血战鱿鱼轮内发鱼；若本轮结束则桌上结算筹码。
 * 不负责开新轮（开轮在局间、下一手倒计时前进行）。
 */
export function applySquidEffectsAtHandEnd(params: {
  roomId: number
  seatedPlayersInHand: Player[]
  handPayload: HandEndedPayload
  penaltyBb: number
  bigBlind: number
}): SquidHandEndEffects {
  const round = getRoomSquidRound(params.roomId)
  if (!round || round.phase !== 'active') {
    return emptyMaps()
  }

  const participantSet = new Set(round.participantUserIds)
  const soloWinnerId = resolveSoloMainPotWinnerForSquid({
    handPayload: params.handPayload,
    seatedPlayers: params.seatedPlayersInHand
  })
  const showed =
    soloWinnerId != null &&
    winnerShowedAtShowdownForSquid({
      winnerUserId: soloWinnerId,
      seatedPlayers: params.seatedPlayersInHand
    })

  let fishAwardedUserId: number | null = null
  if (
    soloWinnerId != null &&
    participantSet.has(soloWinnerId) &&
    round.inventoryRemaining > 0 &&
    isEligibleForSquidFishAward({
      outcome: params.handPayload.outcome,
      soloMainPotWinnerUserId: soloWinnerId,
      winnerShowedAtShowdown: showed
    })
  ) {
    awardSquidFish(params.roomId, soloWinnerId)
    fishAwardedUserId = soloWinnerId
  }

  const afterFish = getRoomSquidRound(params.roomId)
  if (!afterFish || afterFish.phase !== 'active') {
    return { ...emptyMaps(), fishAwardedUserId }
  }

  if (
    !shouldEndSquidBloodBattleRound({
      participantUserIds: afterFish.participantUserIds,
      fishByUserId: afterFish.fishByUserId,
      inventoryRemaining: afterFish.inventoryRemaining
    })
  ) {
    return { ...emptyMaps(), fishAwardedUserId }
  }

  const endedSnapshot: RoomSquidRoundState = {
    ...afterFish,
    fishByUserId: { ...afterFish.fishByUserId }
  }

  const settlement = applySquidSettlementOnTable({
    seatedPlayers: params.seatedPlayersInHand,
    participantUserIds: afterFish.participantUserIds,
    fishByUserId: afterFish.fishByUserId,
    penaltyBb: params.penaltyBb,
    bigBlind: params.bigBlind
  })

  clearRoomSquidRound(params.roomId)

  return {
    squidSettlePaid: settlement.paidByUserId,
    squidSettleReceived: settlement.receivedByUserId,
    roundEnded: true,
    fishAwardedUserId,
    roundEndedSnapshot: endedSnapshot
  }
}
