import {
  type SquidFishMap,
  squidTotalFishInventory,
  SQUID_MIN_PARTICIPANTS_HARD
} from './bloodBattle'

export type RoomSquidRoundPhase = 'idle' | 'active' | 'settling'

export type RoomSquidRoundState = {
  phase: RoomSquidRoundPhase
  roundIndex: number
  participantUserIds: number[]
  fishByUserId: Record<number, number>
  totalInventory: number
  inventoryRemaining: number
}

const roundsByRoomId = new Map<number, RoomSquidRoundState>()

export function getRoomSquidRound(roomId: number): RoomSquidRoundState | null {
  return roundsByRoomId.get(roomId) ?? null
}

export function clearRoomSquidRound(roomId: number): void {
  roundsByRoomId.delete(roomId)
}

/** 本轮结算完毕：保留房间鱿鱼上下文，供客户端左上角库存常驻（轮间为 0，下轮开局再刷新） */
export function markSquidRoundIdleAfterSettle(
  roomId: number,
  from: RoomSquidRoundState
): RoomSquidRoundState {
  const state: RoomSquidRoundState = {
    phase: 'idle',
    roundIndex: from.roundIndex,
    participantUserIds: [],
    fishByUserId: {},
    totalInventory: from.totalInventory,
    inventoryRemaining: 0
  }
  roundsByRoomId.set(roomId, state)
  return state
}

export function canStartSquidRound(
  squidGameEnabled: boolean,
  minParticipantsConfigured: number,
  seatedSquidEligibleUserIds: number[]
): boolean {
  if (!squidGameEnabled) return false
  const minN = Math.max(
    SQUID_MIN_PARTICIPANTS_HARD,
    Math.floor(minParticipantsConfigured)
  )
  return seatedSquidEligibleUserIds.length >= minN
}

export function startSquidRound(params: {
  roomId: number
  participantUserIds: number[]
}): RoomSquidRoundState {
  const participantUserIds = [...new Set(params.participantUserIds)].sort(
    (a, b) => a - b
  )
  const totalInventory = squidTotalFishInventory(participantUserIds.length)
  const fishByUserId: Record<number, number> = {}
  for (const id of participantUserIds) fishByUserId[id] = 0
  const prev = roundsByRoomId.get(params.roomId)
  const roundIndex = (prev?.roundIndex ?? 0) + 1
  const state: RoomSquidRoundState = {
    phase: 'active',
    roundIndex,
    participantUserIds,
    fishByUserId,
    totalInventory,
    inventoryRemaining: totalInventory
  }
  roundsByRoomId.set(params.roomId, state)
  return state
}

export function toSquidFishMap(
  fishByUserId: Record<number, number>
): SquidFishMap {
  return fishByUserId
}

/** 轮末：停止发鱼，保留参与者与鱼数，待 WS 结算弹层后再 idle */
export function markSquidRoundSettling(
  roomId: number
): RoomSquidRoundState | null {
  const state = roundsByRoomId.get(roomId)
  if (!state || state.phase !== 'active') return null
  const next: RoomSquidRoundState = {
    ...state,
    phase: 'settling',
    inventoryRemaining: 0
  }
  roundsByRoomId.set(roomId, next)
  return next
}

export function toWsSquidRoundSnapshot(
  state: RoomSquidRoundState
): import('@wishufree/texas-ws-contract').WsSquidRoundSnapshot {
  return {
    phase: state.phase,
    roundIndex: state.roundIndex,
    totalInventory: state.totalInventory,
    inventoryRemaining: state.inventoryRemaining,
    participantUserIds: [...state.participantUserIds],
    fishByUserId: { ...state.fishByUserId }
  }
}

export function awardSquidFish(roomId: number, userId: number): boolean {
  const state = roundsByRoomId.get(roomId)
  if (!state || state.phase !== 'active') return false
  if (!state.participantUserIds.includes(userId)) return false
  if (state.inventoryRemaining <= 0) return false
  state.fishByUserId[userId] = (state.fishByUserId[userId] ?? 0) + 1
  state.inventoryRemaining -= 1
  return true
}

export function buildSquidRoundSnapshot(
  roomId: number
): RoomSquidRoundState | null {
  return getRoomSquidRound(roomId)
}
