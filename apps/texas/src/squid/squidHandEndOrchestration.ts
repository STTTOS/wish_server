import type { Player } from 'texas-poker-core'
import type { TexasDomainEvent } from 'texas-poker-core'

import { applySquidSettlementOnTable } from './applySquidSettlementOnTable'
import { addOffTableSquidToReportingMaps } from './squidSettlementReporting'
import {
  winnerShowedAtShowdownForSquid,
  resolveSoloMainPotWinnerForSquid
} from './resolveSquidMainPotWinner'
import {
  awardSquidFish,
  toSquidFishMap,
  getRoomSquidRound,
  markSquidRoundSettling,
  type RoomSquidRoundState
} from './roomSquidRuntime'
import {
  isEligibleForSquidFishAward,
  computeSquidBloodBattleLedger,
  shouldEndSquidBloodBattleRound,
  squidFishCountRequiresActiveShow
} from './bloodBattle'

type HandEndedPayload = Extract<
  TexasDomainEvent,
  { type: 'HandEnded' }
>['payload']

export type SquidHandEndEffects = {
  squidSettlePaid: Map<number, number>
  squidSettleReceived: Map<number, number>
  /** 桌上实收/实付（已写入 pl.wager） */
  squidChipSettlePaid: Map<number, number>
  squidChipSettleReceived: Map<number, number>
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
  squidChipSettlePaid: new Map(),
  squidChipSettleReceived: new Map(),
  roundEnded: false,
  fishAwardedUserId: null,
  squidAutoShownUserId: null,
  roundEndedSnapshot: null
})

/**
 * 一手扑克结束后：在血战鱿鱼轮内发鱼；若本轮结束则桌上结算筹码。
 * 不负责开新轮（开轮在下一手分角色后、发底牌前，与首局相同）。
 */
export function applySquidEffectsAtHandEnd(params: {
  roomId: number
  /** 本手 on-set，用于独赢/亮牌判定 */
  seatedPlayersInHand: Player[]
  /** 轮末筹码结算用：本轮参与者中仍在房间 engine 内的玩家 */
  settlementPlayers: Player[]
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

  const settling = markSquidRoundSettling(params.roomId)
  if (!settling) {
    return { ...emptyMaps(), fishAwardedUserId, squidAutoShownUserId }
  }

  const endedSnapshot: RoomSquidRoundState = {
    ...settling,
    fishByUserId: { ...settling.fishByUserId }
  }

  const fishMap = toSquidFishMap(settling.fishByUserId)
  const ideal = computeSquidBloodBattleLedger({
    participantUserIds: settling.participantUserIds,
    fishByUserId: fishMap,
    penaltyBb: params.penaltyBb,
    bigBlind: params.bigBlind
  })
  const settlement = applySquidSettlementOnTable({
    seatedPlayers: params.settlementPlayers,
    participantUserIds: settling.participantUserIds,
    fishByUserId: fishMap,
    penaltyBb: params.penaltyBb,
    bigBlind: params.bigBlind
  })

  const resolvedSettlementIds = new Set(
    params.settlementPlayers.map((pl) => pl.getUserInfo().id)
  )
  const squidChipSettlePaid = new Map(settlement.paidByUserId)
  const squidChipSettleReceived = new Map(settlement.receivedByUserId)
  const squidSettlePaid = new Map(settlement.paidByUserId)
  const squidSettleReceived = new Map(settlement.receivedByUserId)
  addOffTableSquidToReportingMaps({
    participantUserIds: settling.participantUserIds,
    fishByUserId: fishMap,
    penaltyBb: params.penaltyBb,
    bigBlind: params.bigBlind,
    resolvedPlayerUserIds: resolvedSettlementIds,
    idealPaidByUserId: ideal.paidByUserId,
    squidSettlePaid,
    squidSettleReceived
  })

  return {
    squidSettlePaid,
    squidSettleReceived,
    squidChipSettlePaid,
    squidChipSettleReceived,
    roundEnded: true,
    fishAwardedUserId,
    squidAutoShownUserId,
    roundEndedSnapshot: endedSnapshot
  }
}
