import type { Player } from 'texas-poker-core'
import type { TexasDomainEvent } from 'texas-poker-core'

type HandEndedPayload = Extract<
  TexasDomainEvent,
  { type: 'HandEnded' }
>['payload']

/** 独赢主池玩家；平分主池或仅边池胜返回 null */
export function resolveSoloMainPotWinnerForSquid(params: {
  handPayload: HandEndedPayload
  seatedPlayers: Player[]
}): number | null {
  const { handPayload: p, seatedPlayers } = params
  if (p.outcome === 'fold_win') {
    const active = seatedPlayers.filter((pl) => pl.getStatus() !== 'out')
    if (active.length !== 1) return null
    return active[0]!.getUserInfo().id
  }

  const run0 = p.runs?.[0]
  const winnerUserIds = run0?.winnerUserIds
  if (Array.isArray(winnerUserIds) && winnerUserIds.length === 1) {
    return winnerUserIds[0]!
  }

  const active = seatedPlayers.filter((pl) => pl.getStatus() !== 'out')
  if (active.length === 0) return null
  const maxRank = Math.max(...active.map((pl) => pl.rankStrength))
  if (!Number.isFinite(maxRank)) return null
  const atMax = active.filter((pl) => pl.rankStrength === maxRank)
  if (atMax.length !== 1) return null
  return atMax[0]!.getUserInfo().id
}

export function winnerShowedAtShowdownForSquid(params: {
  winnerUserId: number
  seatedPlayers: Player[]
}): boolean {
  const player = params.seatedPlayers.find(
    (pl) => pl.getUserInfo().id === params.winnerUserId
  )
  if (!player) return false
  return player.getStatus() !== 'out'
}
