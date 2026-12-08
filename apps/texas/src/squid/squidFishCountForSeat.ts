import { getRoomSquidRound } from './roomSquidRuntime'

/** 与 WS `game-table-roster` / HTTP 快照 seats 共用：active / settling 轮内参与者返回鱼数。 */
export function squidFishCountForSeat(
  roomId: number,
  userId: number
): number | undefined {
  const squidRound = getRoomSquidRound(roomId)
  if (
    (squidRound?.phase === 'active' || squidRound?.phase === 'settling') &&
    squidRound.participantUserIds.includes(userId)
  ) {
    return Math.max(0, squidRound.fishByUserId[userId] ?? 0)
  }
  return undefined
}
