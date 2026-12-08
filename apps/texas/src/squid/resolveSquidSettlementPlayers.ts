import type { Texas } from 'texas-poker-core'
import type { Player } from 'texas-poker-core'

/** 轮末结算：本轮参与者中仍在 engine 内的玩家（on-set / hang / dealer），含已站起观战但未离房者。 */
export function resolveSquidSettlementPlayers(
  texas: Texas,
  participantUserIds: readonly number[]
): Player[] {
  const byId = new Map<number, Player>()
  for (const pl of texas.room.getPlayersBySeatStatus('on-set')) {
    byId.set(pl.getUserInfo().id, pl)
  }
  for (const pl of texas.room.getPlayersBySeatStatus('hang')) {
    byId.set(pl.getUserInfo().id, pl)
  }
  for (const uid of participantUserIds) {
    if (byId.has(uid)) continue
    const pl = texas.dealer.getById(uid)
    if (pl) byId.set(uid, pl)
  }
  return [...byId.values()]
}
