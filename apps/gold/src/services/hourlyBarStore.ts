/**
 * H1 物化：写入时增量更新；区间缺口从 tick 批量补齐。
 */
import prisma from '../models'
import {
  aggregateTicksToHourly,
  type HourlyBar as AggHourlyBar
} from './hourlyBars'

const HOUR_MS = 60 * 60 * 1000

function hourStart(ts: number): number {
  return Math.floor(ts / HOUR_MS) * HOUR_MS
}

export function upsertHourlyBarFromTick(ts: number, usdOz: number): void {
  if (!(ts > 0) || !(usdOz > 0)) return
  const key = hourStart(ts)
  void mergeHourlyTick(key, usdOz).catch(() => undefined)
}

async function mergeHourlyTick(hourTs: number, usdOz: number): Promise<void> {
  const existing = await prisma.hourlyBar.findUnique({
    where: { ts: BigInt(hourTs) }
  })
  if (!existing) {
    await prisma.hourlyBar.create({
      data: {
        ts: BigInt(hourTs),
        open: usdOz,
        high: usdOz,
        low: usdOz,
        close: usdOz,
        ticks: 1,
        source: 'tick-agg'
      }
    })
    return
  }
  await prisma.hourlyBar.update({
    where: { ts: BigInt(hourTs) },
    data: {
      high: Math.max(existing.high, usdOz),
      low: Math.min(existing.low, usdOz),
      close: usdOz,
      ticks: existing.ticks + 1
    }
  })
}

export type HourlyBarDto = {
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
  ticks: number;
  source: 'tick-agg';
};

function toDto(row: {
  ts: bigint;
  open: number;
  high: number;
  low: number;
  close: number;
  ticks: number;
  source: string;
}): HourlyBarDto {
  return {
    ts: Number(row.ts),
    open: row.open,
    high: row.high,
    low: row.low,
    close: row.close,
    ticks: row.ticks,
    source: 'tick-agg'
  }
}

/** 从 tick 表回填 [fromTs, toTs] 内缺失的小时桶 */
export async function backfillHourlyBarsFromTicks(
  fromTs: number,
  toTs: number
): Promise<number> {
  const from = Math.min(fromTs, toTs)
  const to = Math.max(fromTs, toTs)
  if (!(to > from)) return 0

  const rows = await prisma.tick.findMany({
    where: { ts: { gte: BigInt(from), lte: BigInt(to) } },
    orderBy: { ts: 'asc' },
    select: { ts: true, usdOz: true }
  })
  const aggregated = aggregateTicksToHourly(
    rows.map((r) => ({ ts: Number(r.ts), usdOz: r.usdOz }))
  )
  let written = 0
  for (const bar of aggregated) {
    await prisma.hourlyBar.upsert({
      where: { ts: BigInt(bar.ts) },
      create: {
        ts: BigInt(bar.ts),
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        ticks: bar.ticks,
        source: 'tick-agg'
      },
      update: {
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        ticks: bar.ticks
      }
    })
    written += 1
  }
  return written
}

/**
 * 返回 [fromTs, toTs) 内小时线；表内不足时从 tick 回填一次再读。
 */
export async function listHourlyBars(
  fromTs: number,
  toTs: number
): Promise<HourlyBarDto[]> {
  const from = Math.min(fromTs, toTs)
  const to = Math.max(fromTs, toTs)
  const hourFrom = hourStart(from)
  const hourTo = hourStart(to)

  let rows = await prisma.hourlyBar.findMany({
    where: {
      ts: { gte: BigInt(hourFrom), lte: BigInt(hourTo) }
    },
    orderBy: { ts: 'asc' }
  })

  const expectedBuckets = Math.max(
    1,
    Math.floor((hourTo - hourFrom) / HOUR_MS) + 1
  )
  if (rows.length < expectedBuckets * 0.25) {
    await backfillHourlyBarsFromTicks(hourFrom, to)
    rows = await prisma.hourlyBar.findMany({
      where: {
        ts: { gte: BigInt(hourFrom), lte: BigInt(hourTo) }
      },
      orderBy: { ts: 'asc' }
    })
  }

  return rows.map(toDto).filter((b) => b.ts >= hourFrom && b.ts < to + HOUR_MS)
}

export function aggregateDtos(bars: AggHourlyBar[]): HourlyBarDto[] {
  return bars.map((b) => ({ ...b, source: 'tick-agg' as const }))
}
