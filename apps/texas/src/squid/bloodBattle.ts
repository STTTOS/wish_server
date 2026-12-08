/** 血战鱿鱼：纯规则与结算（与 texas-poker-core 同源，发布 core 后可改 re-export） */

export const SQUID_EXTRA_FISH_PER_ROUND = 4
export const SQUID_MIN_PARTICIPANTS_HARD = 3

export const SQUID_FISH_TIER_THRESHOLDS = [1, 3, 5, 7, 9, 11, 13] as const
export const SQUID_FISH_TIER_MULTIPLIERS = [1, 2, 4, 8, 16, 32, 32] as const

export function squidTotalFishInventory(participantCount: number): number {
  const n = Math.max(0, Math.floor(participantCount))
  return n + SQUID_EXTRA_FISH_PER_ROUND
}

export function squidPenaltyMultiplier(fishCount: number): number {
  const c = Math.max(0, Math.floor(fishCount))
  if (c <= 0) return 0
  let tier = 0
  for (let i = SQUID_FISH_TIER_THRESHOLDS.length - 1; i >= 0; i -= 1) {
    if (c >= SQUID_FISH_TIER_THRESHOLDS[i]!) {
      tier = i
      break
    }
  }
  return SQUID_FISH_TIER_MULTIPLIERS[tier] ?? 1
}

export function squidReceivableFromOneLoser(params: {
  holderFishCount: number
  penaltyBb: number
  bigBlind: number
}): number {
  const { holderFishCount, penaltyBb, bigBlind } = params
  const fish = Math.max(0, Math.floor(holderFishCount))
  if (fish <= 0) return 0
  const bb = Math.max(1, Math.floor(bigBlind))
  const unitBb = Math.max(1, Math.floor(penaltyBb))
  const mult = squidPenaltyMultiplier(fish)
  return fish * unitBb * bb * mult
}

export type SquidFishMap = Readonly<Record<number, number>>

export function computeSquidBloodBattleLedger(params: {
  participantUserIds: readonly number[]
  fishByUserId: SquidFishMap
  penaltyBb: number
  bigBlind: number
}): {
  paidByUserId: Map<number, number>
  receivedByUserId: Map<number, number>
} {
  const paidByUserId = new Map<number, number>()
  const receivedByUserId = new Map<number, number>()
  const { participantUserIds, fishByUserId, penaltyBb, bigBlind } = params
  const participants = new Set(participantUserIds)

  const holders: Array<{ userId: number; fish: number }> = []
  const zeroFish: number[] = []

  for (const userId of participants) {
    const fish = Math.max(0, Math.floor(fishByUserId[userId] ?? 0))
    if (fish > 0) holders.push({ userId, fish })
    else zeroFish.push(userId)
  }

  if (zeroFish.length === 0 || holders.length === 0) {
    return { paidByUserId, receivedByUserId }
  }

  for (const loserId of zeroFish) {
    let loserPaid = 0
    for (const h of holders) {
      const due = squidReceivableFromOneLoser({
        holderFishCount: h.fish,
        penaltyBb,
        bigBlind
      })
      if (due <= 0) continue
      loserPaid += due
      receivedByUserId.set(
        h.userId,
        (receivedByUserId.get(h.userId) ?? 0) + due
      )
    }
    if (loserPaid > 0) paidByUserId.set(loserId, loserPaid)
  }

  return { paidByUserId, receivedByUserId }
}

export function countParticipantsWithoutFish(params: {
  participantUserIds: readonly number[]
  fishByUserId: SquidFishMap
}): number {
  let n = 0
  for (const id of params.participantUserIds) {
    if ((params.fishByUserId[id] ?? 0) <= 0) n += 1
  }
  return n
}

export function shouldEndSquidBloodBattleRound(params: {
  participantUserIds: readonly number[]
  fishByUserId: SquidFishMap
  inventoryRemaining: number
}): boolean {
  const inventory = Math.max(0, Math.floor(params.inventoryRemaining))
  if (inventory <= 0) return true
  return (
    countParticipantsWithoutFish({
      participantUserIds: params.participantUserIds,
      fishByUserId: params.fishByUserId
    }) <= 1
  )
}

export type SquidFishAwardEligibility = {
  outcome: 'showdown' | 'fold_win'
  soloMainPotWinnerUserId: number | null
  winnerShowedAtShowdown: boolean
}

export function isEligibleForSquidFishAward(
  input: SquidFishAwardEligibility
): boolean {
  const winnerId = input.soloMainPotWinnerUserId
  if (winnerId == null) return false
  if (input.outcome === 'fold_win') return true
  return input.winnerShowedAtShowdown
}
