import type { Player } from 'texas-poker-core'
import type { TexasDomainEvent } from 'texas-poker-core'

import { applySquidSettlementOnTable } from './applySquidSettlementOnTable'
import {
  winnerShowedAtShowdownForSquid,
  resolveSoloMainPotWinnerForSquid
} from './resolveSquidMainPotWinner'
import {
  isEligibleForSquidFishAward,
  shouldEndSquidBloodBattleRound,
  squidFishCountRequiresActiveShow
} from './bloodBattle'
import {
  awardSquidFish,
  getRoomSquidRound,
  type RoomSquidRoundState,
  markSquidRoundIdleAfterSettle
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
  /** 本手获第 1/3 条鱼：局末自动亮牌（同 27o） */
  squidAutoShownUserId: number | null
  /** 轮结清零前的快照，供 WS 弹层 */
  roundEndedSnapshot: RoomSquidRoundState | null
}

const emptyMaps = (): SquidHandEndEffects => ({
  squidSettlePaid: new Map(),
  squidSettleReceived: new Map(),
  roundEnded: false,
  fishAwardedUserId: null,
  squidAutoShownUserId: null,
  roundEndedSnapshot: null
})

/**
 * 一手扑克结束后：在血战鱿鱼轮内发鱼；若本轮结束则桌上结算筹码。
 * 不负责开新轮（首手在 HandStarted、此后局间在 HandEnded 后开轮）。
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
  let squidAutoShownUserId: number | null = null
  if (soloWinnerId != null && participantSet.has(soloWinnerId)) {
    const fishBefore = Math.max(0, round.fishByUserId[soloWinnerId] ?? 0)
    if (
      round.inventoryRemaining > 0 &&
      isEligibleForSquidFishAward({
        outcome: params.handPayload.outcome,
        soloMainPotWinnerUserId: soloWinnerId,
        winnerShowedAtShowdown: showed,
        holderFishCountBeforeAward: fishBefore
      })
    ) {
      awardSquidFish(params.roomId, soloWinnerId)
      fishAwardedUserId = soloWinnerId
      const fishAfter = fishBefore + 1
      if (squidFishCountRequiresActiveShow(fishAfter)) {
        squidAutoShownUserId = soloWinnerId
      }
    }
  }

  const afterFish = getRoomSquidRound(params.roomId)
  if (!afterFish || afterFish.phase !== 'active') {
    return { ...emptyMaps(), fishAwardedUserId, squidAutoShownUserId }
  }

  if (
    !shouldEndSquidBloodBattleRound({
      participantUserIds: afterFish.participantUserIds,
      fishByUserId: afterFish.fishByUserId,
      inventoryRemaining: afterFish.inventoryRemaining
    })
  ) {
    return { ...emptyMaps(), fishAwardedUserId, squidAutoShownUserId }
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

  markSquidRoundIdleAfterSettle(params.roomId, endedSnapshot)

  return {
    squidSettlePaid: settlement.paidByUserId,
    squidSettleReceived: settlement.receivedByUserId,
    roundEnded: true,
    fishAwardedUserId,
    squidAutoShownUserId,
    roundEndedSnapshot: endedSnapshot
  }
}
