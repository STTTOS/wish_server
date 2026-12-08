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
  if (getRoomSquidRound(params.roomId)) return null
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
  return round?.phase === 'active'
}
