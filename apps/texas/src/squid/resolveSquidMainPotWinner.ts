import type { Player } from 'texas-poker-core'
import type { TexasDomainEvent } from 'texas-poker-core'

type HandEndedPayload = Extract<
  TexasDomainEvent,
  { type: 'HandEnded' }
>['payload']

function soloWinnerIdFromRunWinnerUserIds(
  winnerUserIds: number[] | undefined
): number | null {
  if (!Array.isArray(winnerUserIds) || winnerUserIds.length !== 1) {
    return null
  }
  return winnerUserIds[0]!
}

/**
 * 独赢主池：弃牌胜唯一未 fold；摊牌为仍在场玩家中牌力唯一最大。
 * 二次跑马：两跑均须同一人为唯一最大牌力，否则不发鱼。
 */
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

  const runCount = p.runCount ?? 1
  if (runCount === 2 && Array.isArray(p.runs) && p.runs.length >= 2) {
    const w1 = soloWinnerIdFromRunWinnerUserIds(p.runs[0]?.winnerUserIds)
    const w2 = soloWinnerIdFromRunWinnerUserIds(p.runs[1]?.winnerUserIds)
    if (w1 == null || w2 == null || w1 !== w2) return null
    return w1
  }

  const run0 = p.runs?.[0]
  const winnerUserIds = run0?.winnerUserIds
  const soloFromRun = soloWinnerIdFromRunWinnerUserIds(winnerUserIds)
  if (soloFromRun != null) {
    return soloFromRun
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
