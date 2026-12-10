import { goldSpotFailoverAfterMs } from '../config'
import { logger } from '../logger'

import {
  fetchGoldSpotXaus,
  probeGoldSpotGoldApi,
  type GoldSpotRow
} from './goldSpotSources'

export type ActiveGoldSpotSource = 'gold-api' | 'xaus';

export type GoldSpotRouteStatus = {
  active: ActiveGoldSpotSource;
  /** 本轮故障起算（墙上）；仅 active=gold-api 且主源不健康时有值 */
  primaryBadSince: number | null;
  failoverAfterMs: number;
  lastSwitchAt: number | null;
};

let active: ActiveGoldSpotSource = 'gold-api'
let primaryBadSince: number | null = null
let lastSwitchAt: number | null = null

export function getGoldSpotRouteStatus(): GoldSpotRouteStatus {
  return {
    active,
    primaryBadSince,
    failoverAfterMs: goldSpotFailoverAfterMs,
    lastSwitchAt
  }
}

/** 主源须连续不健康达到该时长才切备用（见 config） */
export function primaryUnhealthyLongEnough(
  badSince: number | null,
  now: number,
  afterMs: number
): boolean {
  return badSince != null && now - badSince >= afterMs
}

function switchTo(next: ActiveGoldSpotSource, reason: string) {
  if (active === next) return
  const prev = active
  active = next
  lastSwitchAt = Date.now()
  if (next === 'gold-api') primaryBadSince = null
  logger.info('gold spot route switch', { from: prev, to: next, reason })
}

function markPrimaryBad(now: number) {
  if (primaryBadSince == null) primaryBadSince = now
}

export function _resetGoldSpotRouteForTests() {
  active = 'gold-api'
  primaryBadSince = null
  lastSwitchAt = null
}

/**
 * gold-api 为主：短时故障在 grace 内不落备用 tick；超时后切 xaus。
 * 在 xaus 上每轮先探测 gold-api，恢复即切回。
 */
export async function resolveGoldSpot(): Promise<GoldSpotRow> {
  const now = Date.now()
  const probe = await probeGoldSpotGoldApi()

  if (probe.ok) {
    if (active === 'xaus') {
      switchTo('gold-api', 'primary recovered')
    } else {
      primaryBadSince = null
    }
    return {
      usd: probe.usd,
      source: 'gold-api',
      sourceUpdatedAt: probe.sourceUpdatedAt
    }
  }

  if (active === 'gold-api') {
    markPrimaryBad(now)
    if (
      !primaryUnhealthyLongEnough(primaryBadSince, now, goldSpotFailoverAfterMs)
    ) {
      const waited = primaryBadSince != null ? now - primaryBadSince : 0
      throw new Error(
        `gold-api grace (${probe.reason}): ${waited}ms < ${goldSpotFailoverAfterMs}ms`
      )
    }
    switchTo('xaus', `primary unhealthy: ${probe.reason}`)
    logger.warn('gold-api unavailable beyond grace → xaus', {
      reason: probe.reason,
      badSince: primaryBadSince,
      failoverAfterMs: goldSpotFailoverAfterMs
    })
    return fetchGoldSpotXaus()
  }

  return fetchGoldSpotXaus()
}
