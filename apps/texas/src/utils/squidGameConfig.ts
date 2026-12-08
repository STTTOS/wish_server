import { logger } from '../logger'
import { SQUID_MIN_PARTICIPANTS_HARD } from '../squid/bloodBattle'

const MIN_PENALTY_BB = 1
const MAX_PENALTY_BB = 20
const MAX_MIN_PARTICIPANTS = 9

const DEFAULT_SQUID_MIN_PARTICIPANTS = 3
const DEFAULT_SQUID_PENALTY_BB = 3
/** 发牌后延迟再展示开局弹窗 */
const DEFAULT_SQUID_ROUND_START_AFTER_DEAL_MS = 1_500
/** 本房首轮鱿鱼开局说明弹窗停留（展示后起算） */
const DEFAULT_SQUID_ROUND_START_PACING_MS = 7_000
/** 轮间（roundIndex>1）再开轮说明弹窗停留 */
const DEFAULT_SQUID_ROUND_START_INTER_ROUND_PACING_MS = 3_200
const DEFAULT_SQUID_ROUND_END_PACING_MS = 8_000

export type SquidGameConfigPatch = {
  squidMinParticipants?: unknown
  squidPenaltyBb?: unknown
  squidRoundStartAfterDealMs?: unknown
  squidRoundStartPacingMs?: unknown
  squidRoundStartInterRoundPacingMs?: unknown
  squidRoundEndPacingMs?: unknown
}

export type SquidGameConfigSnapshot = {
  squidMinParticipants: number
  squidPenaltyBb: number
  squidRoundStartAfterDealMs: number
  squidRoundStartPacingMs: number
  squidRoundStartInterRoundPacingMs: number
  squidRoundEndPacingMs: number
}

function clampMs(n: number): number {
  return Math.min(120_000, Math.max(0, Math.trunc(n)))
}

export class SquidGameConfigStore {
  #minParticipants = DEFAULT_SQUID_MIN_PARTICIPANTS
  #penaltyBb = DEFAULT_SQUID_PENALTY_BB
  #roundStartAfterDealMs = DEFAULT_SQUID_ROUND_START_AFTER_DEAL_MS
  #roundStartPacingMs = DEFAULT_SQUID_ROUND_START_PACING_MS
  #roundStartInterRoundPacingMs =
    DEFAULT_SQUID_ROUND_START_INTER_ROUND_PACING_MS
  #roundEndPacingMs = DEFAULT_SQUID_ROUND_END_PACING_MS

  getSnapshot(): SquidGameConfigSnapshot {
    return {
      squidMinParticipants: this.#minParticipants,
      squidPenaltyBb: this.#penaltyBb,
      squidRoundStartAfterDealMs: this.#roundStartAfterDealMs,
      squidRoundStartPacingMs: this.#roundStartPacingMs,
      squidRoundStartInterRoundPacingMs: this.#roundStartInterRoundPacingMs,
      squidRoundEndPacingMs: this.#roundEndPacingMs
    }
  }

  getMinParticipants(): number {
    return this.#minParticipants
  }

  getPenaltyBb(): number {
    return this.#penaltyBb
  }

  getRoundStartAfterDealMs(): number {
    return this.#roundStartAfterDealMs
  }

  getRoundStartPacingMs(): number {
    return this.#roundStartPacingMs
  }

  getRoundStartInterRoundPacingMs(): number {
    return this.#roundStartInterRoundPacingMs
  }

  getRoundEndPacingMs(): number {
    return this.#roundEndPacingMs
  }

  /** 按轮次取开局说明停留：首轮用 squidRoundStartPacingMs，轮间用 InterRound */
  getRoundStartPacingMsForRound(roundIndex: number): number {
    return roundIndex > 1
      ? this.#roundStartInterRoundPacingMs
      : this.#roundStartPacingMs
  }

  /**
   * 发牌后到 start 前的 intro hold。
   * `showIntro=false`（轮间提示关闭）时不占用窗口，交还 nextHandStartAfterDealMs。
   */
  getRoundStartHoldAfterDealMs(params: {
    roundIndex: number
    showIntro: boolean
  }): number {
    if (!params.showIntro) return 0
    return (
      this.#roundStartAfterDealMs +
      this.getRoundStartPacingMsForRound(params.roundIndex)
    )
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
    let afterDeal = this.#roundStartAfterDealMs
    let startP = this.#roundStartPacingMs
    let interStartP = this.#roundStartInterRoundPacingMs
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

    if (input.squidRoundStartAfterDealMs !== undefined) {
      const v = Number(input.squidRoundStartAfterDealMs)
      if (!Number.isFinite(v)) {
        return { ok: false, message: 'squidRoundStartAfterDealMs 无效' }
      }
      afterDeal = clampMs(v)
    }

    if (input.squidRoundStartPacingMs !== undefined) {
      const v = Number(input.squidRoundStartPacingMs)
      if (!Number.isFinite(v)) {
        return { ok: false, message: 'squidRoundStartPacingMs 无效' }
      }
      startP = clampMs(v)
    }

    if (input.squidRoundStartInterRoundPacingMs !== undefined) {
      const v = Number(input.squidRoundStartInterRoundPacingMs)
      if (!Number.isFinite(v)) {
        return {
          ok: false,
          message: 'squidRoundStartInterRoundPacingMs 无效'
        }
      }
      interStartP = clampMs(v)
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
    this.#roundStartAfterDealMs = afterDeal
    this.#roundStartPacingMs = startP
    this.#roundStartInterRoundPacingMs = interStartP
    this.#roundEndPacingMs = endP

    const data = this.getSnapshot()
    logger.info(`[squidGameConfig] updated ${JSON.stringify(data)}`)
    return { ok: true, data }
  }
}

export const squidGameConfig = new SquidGameConfigStore()
