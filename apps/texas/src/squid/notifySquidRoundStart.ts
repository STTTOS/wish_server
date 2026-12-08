import type { Player } from 'texas-poker-core'
import type { RoomSquidRoundState } from './roomSquidRuntime'
import type { GameWsGateway } from '../router/game/services/gameWsGateway'

import { appClientFlags } from '../utils/appClientFlags'
import { squidGameConfig } from '../utils/squidGameConfig'
import { markSquidStartIntroHold } from './squidStartIntroHold'
import { tryStartSquidRoundBetweenHands } from './squidBetweenHands'

/**
 * 满足人数且当前无 active/settling 轮时开轮，并广播 `squid-round-started`。
 * 插入点（首局与后续轮相同）：**发底牌之后**（`start_game` / 局间 `onDeal`）；
 * 客户端 afterDealMs 后展示、pacingMs 停留；服务端 mark intro hold，
 * 在 start / 首位行动前对齐等待（不在 HandEnded drain 里 sleep）。
 *
 * 轮间（roundIndex>1）：用独立 inter-round pacing；若关闭
 * `showSquidInterRoundStartModal` 则不展示说明、hold=0。
 */
export async function notifySquidRoundStartIfEligible(params: {
  roomId: number
  roomKey: string
  matchId: number | null
  squidGameEnabled: boolean
  seatedOnSet: Player[]
  wsGateway: GameWsGateway
}): Promise<RoomSquidRoundState | null> {
  if (!params.squidGameEnabled || params.matchId == null) {
    return null
  }

  const started = tryStartSquidRoundBetweenHands({
    roomId: params.roomId,
    squidGameEnabled: true,
    seatedOnSet: params.seatedOnSet
  })
  if (started == null) {
    return null
  }

  const isInterRound = started.roundIndex > 1
  const showIntro =
    !isInterRound || appClientFlags.getShowSquidInterRoundStartModal()
  const afterDealMs = showIntro ? squidGameConfig.getRoundStartAfterDealMs() : 0
  const pacingMs = showIntro
    ? squidGameConfig.getRoundStartPacingMsForRound(started.roundIndex)
    : 0

  params.wsGateway.notifySquidRoundStarted(params.roomKey, {
    roomId: params.roomId,
    matchId: params.matchId,
    roundIndex: started.roundIndex,
    totalInventory: started.totalInventory,
    participantUserIds: [...started.participantUserIds],
    afterDealMs,
    pacingMs,
    showIntro,
    penaltyBb: squidGameConfig.getPenaltyBb()
  })

  markSquidStartIntroHold(
    params.roomKey,
    squidGameConfig.getRoundStartHoldAfterDealMs({
      roundIndex: started.roundIndex,
      showIntro
    })
  )

  await params.wsGateway.notifyGameTableRosterFromRuntime(
    params.roomKey,
    params.roomId
  )
  return started
}
