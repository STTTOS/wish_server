import type { Player } from 'texas-poker-core'
import type { RoomSquidRoundState } from './roomSquidRuntime'
import type { GameWsGateway } from '../router/game/services/gameWsGateway'

import { squidGameConfig } from '../utils/squidGameConfig'
import { tryStartSquidRoundBetweenHands } from './squidBetweenHands'

/**
 * 满足人数且当前无 active/settling 轮时开轮，并广播 `squid-round-started`。
 * 插入点：**发底牌之后**（首局与局间下一手一致）；客户端按 afterDealMs 延迟展示，
 * 首位 `player-action-required` 时关闭，服务端不 sleep 占锁。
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

  const squidCfg = squidGameConfig.getSnapshot()

  params.wsGateway.notifySquidRoundStarted(params.roomKey, {
    roomId: params.roomId,
    matchId: params.matchId,
    roundIndex: started.roundIndex,
    totalInventory: started.totalInventory,
    participantUserIds: [...started.participantUserIds],
    afterDealMs: squidCfg.squidRoundStartAfterDealMs,
    penaltyBb: squidCfg.squidPenaltyBb
  })

  await params.wsGateway.notifyGameTableRosterFromRuntime(
    params.roomKey,
    params.roomId
  )
  return started
}
