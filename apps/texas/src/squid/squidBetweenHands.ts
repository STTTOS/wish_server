import type { Player } from 'texas-poker-core'

import { squidGameConfig } from '../utils/squidGameConfig'
import {
  startSquidRound,
  getRoomSquidRound,
  canStartSquidRound,
  type RoomSquidRoundState
} from './roomSquidRuntime'

export function tryStartSquidRoundBetweenHands(params: {
  roomId: number
  squidGameEnabled: boolean
  seatedOnSet: Player[]
}): RoomSquidRoundState | null {
  if (!params.squidGameEnabled) return null
  const phase = getRoomSquidRound(params.roomId)?.phase
  if (phase === 'active' || phase === 'settling') return null
  const seatedIds = params.seatedOnSet.map((p) => p.getUserInfo().id)
  const { squidMinParticipants } = squidGameConfig.getSnapshot()
  if (!canStartSquidRound(true, squidMinParticipants, seatedIds)) {
    return null
  }
  return startSquidRound({
    roomId: params.roomId,
    participantUserIds: seatedIds
  })
}

export function isSquidRoundBlockingWatcherSeat(roomId: number): boolean {
  const round = getRoomSquidRound(roomId)
  return round?.phase === 'active' || round?.phase === 'settling'
}

/**
 * 鱿鱼轮进行中：非本轮参与者不得入座（须保持观战；轮结 idle 后再入座参与下一轮）。
 */
export function shouldBlockSquidMidRoundSeat(
  roomId: number,
  userId: number,
  squidGameEnabled: boolean
): boolean {
  if (!squidGameEnabled) return false
  const round = getRoomSquidRound(roomId)
  if (!round || (round.phase !== 'active' && round.phase !== 'settling'))
    return false
  return !round.participantUserIds.includes(userId)
}
