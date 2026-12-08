import { gameRuntimeConfig } from '../utils/gameRuntimeConfig'

/** 本手发牌后若开启了鱿鱼轮且需展示说明：等到 afterDeal+pacing 再 start。holdMs=0 时不占窗口。 */

const holdUntilByRoomKey = new Map<string, number>()

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function markSquidStartIntroHold(roomKey: string, holdMs: number): void {
  const ms = Math.max(0, Math.trunc(holdMs))
  if (ms <= 0) {
    holdUntilByRoomKey.delete(roomKey)
    return
  }
  holdUntilByRoomKey.set(roomKey, Date.now() + ms)
}

export function clearSquidStartIntroHold(roomKey: string): void {
  holdUntilByRoomKey.delete(roomKey)
}

export function hasSquidStartIntroHold(roomKey: string): boolean {
  return holdUntilByRoomKey.has(roomKey)
}

/** 若本手标记了开局说明停留，阻塞到截止时刻（仅用于 deal→start，不占 HandEnded drain）。 */
export async function waitSquidStartIntroHoldIfAny(
  roomKey: string
): Promise<void> {
  const until = holdUntilByRoomKey.get(roomKey)
  if (until == null) return
  holdUntilByRoomKey.delete(roomKey)
  const left = until - Date.now()
  if (left > 0) await sleep(left)
}

/**
 * 发牌后 → start 前唯一等待入口（互斥）：
 * - 本手刚开鱿鱼轮：只等 afterDeal+pacing（说明弹窗）
 * - 否则：只等 nextHandStartAfterDealMs（普通看牌）
 */
export async function awaitPostDealBeforeStart(roomKey: string): Promise<void> {
  if (hasSquidStartIntroHold(roomKey)) {
    await waitSquidStartIntroHoldIfAny(roomKey)
    return
  }
  const ms = gameRuntimeConfig.getNextHandStartAfterDealMs()
  if (ms > 0) await sleep(ms)
}
