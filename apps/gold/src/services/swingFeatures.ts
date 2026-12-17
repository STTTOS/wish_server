/**
 * 正向波段特征：检测算法见 ./swingRanges（与桌面 gold-core 对齐）。
 */
import prisma from '../models'
import {
  DEFAULT_SWING_MIN_AMP_CNY_G,
  DEFAULT_SWING_MIN_AMP_FLOOR_CNY_G,
  detectPositiveSwingRanges,
  type SwingRangeLeg
} from './swingRanges'
import { type HourlyBar } from './hourlyBars'
import { listHourlyBars } from './hourlyBarStore'
import { upsertSwingWindowSnapshot } from './swingSnapshot'

export type { SwingRangeLeg }

const HOUR_MS = 60 * 60 * 1000
const SWING_MAX_RANGE_MS = 92 * 24 * HOUR_MS

export type SwingFeaturesReport = {
  hours: number;
  minAmpCnyG: number;
  fx: number | null;
  fromTs: number;
  toTs: number;
  asOfTs: number;
  tickCount: number;
  barCount: number;
  legs: SwingRangeLeg[];
  maxAmpCnyG: number | null;
  bars: HourlyBar[];
};

export function clampSwingHours(hours: number): number {
  if (!Number.isFinite(hours) || hours <= 0) return 48
  return Math.min(92 * 24, Math.max(6, Math.floor(hours)))
}

export function resolveSwingTimeWindow(opts: {
  hours?: number;
  fromTs?: number;
  toTs?: number;
  now?: number;
}): { fromTs: number; toTs: number; hours: number } {
  const now = opts.now ?? Date.now()
  if (
    opts.fromTs != null &&
    opts.toTs != null &&
    Number.isFinite(opts.fromTs) &&
    Number.isFinite(opts.toTs)
  ) {
    let fromTs = Math.min(opts.fromTs, opts.toTs)
    let toTs = Math.max(opts.fromTs, opts.toTs)
    if (toTs > now) toTs = now
    if (toTs - fromTs > SWING_MAX_RANGE_MS) {
      fromTs = toTs - SWING_MAX_RANGE_MS
    }
    const minSpan = 6 * HOUR_MS
    if (toTs - fromTs < minSpan) fromTs = toTs - minSpan
    const hours = Math.max(6, Math.ceil((toTs - fromTs) / HOUR_MS))
    return { fromTs, toTs, hours }
  }
  const hours = clampSwingHours(opts.hours ?? 48)
  return { fromTs: now - hours * HOUR_MS, toTs: now, hours }
}

export function clampMinAmpCnyG(v: number): number {
  if (!Number.isFinite(v) || v < DEFAULT_SWING_MIN_AMP_FLOOR_CNY_G) {
    return DEFAULT_SWING_MIN_AMP_FLOOR_CNY_G
  }
  return v
}

export async function buildSwingFeatures(opts: {
  hours?: number;
  fromTs?: number;
  toTs?: number;
  minAmpCnyG?: number;
  includeBars?: boolean;
  now?: number;
}): Promise<SwingFeaturesReport> {
  const minAmpCnyG = clampMinAmpCnyG(
    opts.minAmpCnyG ?? DEFAULT_SWING_MIN_AMP_CNY_G
  )
  const includeBars = Boolean(opts.includeBars)
  const { fromTs, toTs, hours } = resolveSwingTimeWindow(opts)

  const bars = (await listHourlyBars(fromTs, toTs)) as HourlyBar[]

  const fxRow = await prisma.tick.findFirst({
    where: { ts: { lte: BigInt(toTs) } },
    orderBy: { ts: 'desc' },
    select: { usdCny: true }
  })
  const fx = fxRow?.usdCny != null && fxRow.usdCny > 0 ? fxRow.usdCny : null

  const tickCount = bars.reduce((sum, b) => sum + (b.ticks || 0), 0)

  const legs =
    fx != null ? detectPositiveSwingRanges(bars, fx, { minAmpCnyG }) : []
  const maxAmpCnyG =
    legs.length > 0 ? Math.max(...legs.map((l) => l.ampCnyG)) : null

  const report = {
    hours,
    minAmpCnyG,
    fx,
    fromTs,
    toTs,
    asOfTs: toTs,
    tickCount,
    barCount: bars.length,
    legs,
    maxAmpCnyG,
    bars: includeBars ? bars : []
  }

  void upsertSwingWindowSnapshot({
    fromTs,
    toTs,
    minAmpCnyG,
    fx,
    legs
  }).catch(() => undefined)

  return report
}
