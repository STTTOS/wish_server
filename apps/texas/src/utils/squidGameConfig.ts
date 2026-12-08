import { logger } from '../logger'
import { SQUID_MIN_PARTICIPANTS_HARD } from '../squid/bloodBattle'

const MIN_PENALTY_BB = 1
const MAX_PENALTY_BB = 20
const MAX_MIN_PARTICIPANTS = 9

const DEFAULT_SQUID_MIN_PARTICIPANTS = 3
const DEFAULT_SQUID_PENALTY_BB = 3
const DEFAULT_SQUID_ROUND_START_PACING_MS = 7_000
const DEFAULT_SQUID_ROUND_END_PACING_MS = 8_000
const DEFAULT_SQUID_ROUND_START_AFTER_ROLES_MS = 1_200
const DEFAULT_SQUID_ROUND_END_AFTER_GAME_END_MS = 4_000

export type SquidGameConfigPatch = {
  squidMinParticipants?: unknown
  squidPenaltyBb?: unknown
  squidRoundStartAfterRolesMs?: unknown
  squidRoundStartPacingMs?: unknown
  squidRoundEndAfterGameEndMs?: unknown
  squidRoundEndPacingMs?: unknown
}

export type SquidGameConfigSnapshot = {
  squidMinParticipants: number
  squidPenaltyBb: number
  squidRoundStartAfterRolesMs: number
  squidRoundStartPacingMs: number
  squidRoundEndAfterGameEndMs: number
  squidRoundEndPacingMs: number
}

function clampMs(n: number): number {
  return Math.min(120_000, Math.max(0, Math.trunc(n)))
}

export class SquidGameConfigStore {
  #minParticipants = DEFAULT_SQUID_MIN_PARTICIPANTS
  #penaltyBb = DEFAULT_SQUID_PENALTY_BB
  #roundStartAfterRolesMs = DEFAULT_SQUID_ROUND_START_AFTER_ROLES_MS
  #roundStartPacingMs = DEFAULT_SQUID_ROUND_START_PACING_MS
  #roundEndAfterGameEndMs = DEFAULT_SQUID_ROUND_END_AFTER_GAME_END_MS
  #roundEndPacingMs = DEFAULT_SQUID_ROUND_END_PACING_MS

  getSnapshot(): SquidGameConfigSnapshot {
    return {
      squidMinParticipants: this.#minParticipants,
      squidPenaltyBb: this.#penaltyBb,
      squidRoundStartAfterRolesMs: this.#roundStartAfterRolesMs,
      squidRoundStartPacingMs: this.#roundStartPacingMs,
      squidRoundEndAfterGameEndMs: this.#roundEndAfterGameEndMs,
      squidRoundEndPacingMs: this.#roundEndPacingMs
    }
  }

  getMinParticipants(): number {
    return this.#minParticipants
  }

  getPenaltyBb(): number {
    return this.#penaltyBb
  }

  getRoundStartPacingMs(): number {
    return this.#roundStartPacingMs
  }

  getRoundEndPacingMs(): number {
    return this.#roundEndPacingMs
  }

  applyPatch(
    input: SquidGameConfigPatch
  ):
    | { ok: true; data: SquidGameConfigSnapshot }
    | { ok: false; message: string } {
    const touched = Object.keys(input).filter(
      (k) => input[k as keyof SquidGameConfigPatch] !== undefined
    )
    if (touched.length === 0) {
      return { ok: false, message: '请至少传入一个鱿鱼配置字段' }
    }

    let minP = this.#minParticipants
    let penalty = this.#penaltyBb
    let afterRoles = this.#roundStartAfterRolesMs
    let startP = this.#roundStartPacingMs
    let endAfterGameEnd = this.#roundEndAfterGameEndMs
    let endP = this.#roundEndPacingMs

    if (input.squidMinParticipants !== undefined) {
      const v = Number(input.squidMinParticipants)
      if (!Number.isInteger(v) || v < SQUID_MIN_PARTICIPANTS_HARD) {
        return {
          ok: false,
          message: `squidMinParticipants 须为 ≥${SQUID_MIN_PARTICIPANTS_HARD} 的整数`
        }
      }
      if (v > MAX_MIN_PARTICIPANTS) {
        return {
          ok: false,
          message: `squidMinParticipants 不能超过 ${MAX_MIN_PARTICIPANTS}`
        }
      }
      minP = v
    }

    if (input.squidPenaltyBb !== undefined) {
      const v = Number(input.squidPenaltyBb)
      if (!Number.isInteger(v) || v < MIN_PENALTY_BB || v > MAX_PENALTY_BB) {
        return {
          ok: false,
          message: `squidPenaltyBb 须为 ${MIN_PENALTY_BB}～${MAX_PENALTY_BB} 的整数`
        }
      }
      penalty = v
    }

    if (input.squidRoundStartAfterRolesMs !== undefined) {
      const v = Number(input.squidRoundStartAfterRolesMs)
      if (!Number.isFinite(v)) {
        return { ok: false, message: 'squidRoundStartAfterRolesMs 无效' }
      }
      afterRoles = clampMs(v)
    }

    if (input.squidRoundStartPacingMs !== undefined) {
      const v = Number(input.squidRoundStartPacingMs)
      if (!Number.isFinite(v)) {
        return { ok: false, message: 'squidRoundStartPacingMs 无效' }
      }
      startP = clampMs(v)
    }

    if (input.squidRoundEndAfterGameEndMs !== undefined) {
      const v = Number(input.squidRoundEndAfterGameEndMs)
      if (!Number.isFinite(v)) {
        return { ok: false, message: 'squidRoundEndAfterGameEndMs 无效' }
      }
      endAfterGameEnd = clampMs(v)
    }

    if (input.squidRoundEndPacingMs !== undefined) {
      const v = Number(input.squidRoundEndPacingMs)
      if (!Number.isFinite(v)) {
        return { ok: false, message: 'squidRoundEndPacingMs 无效' }
      }
      endP = clampMs(v)
    }

    this.#minParticipants = minP
    this.#penaltyBb = penalty
    this.#roundStartAfterRolesMs = afterRoles
    this.#roundStartPacingMs = startP
    this.#roundEndAfterGameEndMs = endAfterGameEnd
    this.#roundEndPacingMs = endP

    const data = this.getSnapshot()
    logger.info(`[squidGameConfig] updated ${JSON.stringify(data)}`)
    return { ok: true, data }
  }
}

export const squidGameConfig = new SquidGameConfigStore()
