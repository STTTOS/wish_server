import type { Player } from 'texas-poker-core'
import type { RoomSquidRoundState } from './roomSquidRuntime'
import type { GameWsGateway } from '../router/game/services/gameWsGateway'

import { squidGameConfig } from '../utils/squidGameConfig'
import { tryStartSquidRoundBetweenHands } from './squidBetweenHands'

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 满足人数且当前无 active/settling 轮时开轮，并广播 `squid-round-started` + pacing。
 * 插入点：**分角色之后、发底牌之前**（首局与局间下一手一致）；轮结后不在 `HandEnded` 立刻开新轮。
 */
export async function notifySquidRoundStartIfEligible(params: {
  roomId: number
  roomKey: string
  matchId: number | null
  squidGameEnabled: boolean
  seatedOnSet: Player[]
  wsGateway: GameWsGateway
}): Promise<RoomSquidRoundState | null> {
  const started = tryStartSquidRoundBetweenHands({
    roomId: params.roomId,
    squidGameEnabled: params.squidGameEnabled,
    seatedOnSet: params.seatedOnSet
  })
  if (!started || params.matchId == null) return started

  const squidCfg = squidGameConfig.getSnapshot()
  params.wsGateway.notifySquidRoundStarted(params.roomKey, {
    roomId: params.roomId,
    matchId: params.matchId,
    roundIndex: started.roundIndex,
    totalInventory: started.totalInventory,
    participantUserIds: [...started.participantUserIds],
    pacingMs: squidCfg.squidRoundStartPacingMs,
    penaltyBb: squidCfg.squidPenaltyBb
  })
  await sleep(squidCfg.squidRoundStartPacingMs)
  await params.wsGateway.notifyGameTableRosterFromRuntime(
    params.roomKey,
    params.roomId
  )
  return started
}
