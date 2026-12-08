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

  const matchId = params.matchId
  const squidCfg = squidGameConfig.getSnapshot()

  // 仅在实际广播 squid-round-started 时占用节奏（afterRoles + 弹层 pacing）
  const afterRolesMs = Math.max(0, squidCfg.squidRoundStartAfterRolesMs)
  if (afterRolesMs > 0) {
    await sleep(afterRolesMs)
  }

  params.wsGateway.notifySquidRoundStarted(params.roomKey, {
    roomId: params.roomId,
    matchId,
    roundIndex: started.roundIndex,
    totalInventory: started.totalInventory,
    participantUserIds: [...started.participantUserIds],
    pacingMs: squidCfg.squidRoundStartPacingMs,
    penaltyBb: squidCfg.squidPenaltyBb
  })

  const startPacingMs = Math.max(0, squidCfg.squidRoundStartPacingMs)
  if (startPacingMs > 0) {
    await sleep(startPacingMs)
  }

  await params.wsGateway.notifyGameTableRosterFromRuntime(
    params.roomKey,
    params.roomId
  )
  return started
}
