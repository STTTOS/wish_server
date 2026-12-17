import prisma from '../models'

import type { SwingRangeLeg } from '@london-gold/core'

export async function upsertSwingWindowSnapshot(opts: {
  fromTs: number;
  toTs: number;
  minAmpCnyG: number;
  fx: number | null;
  legs: SwingRangeLeg[];
}): Promise<void> {
  const { fromTs, toTs, minAmpCnyG, fx, legs } = opts
  const totalAmpCnyG =
    legs.length > 0 ? legs.reduce((sum, leg) => sum + leg.ampCnyG, 0) : null
  const maxAmpCnyG =
    legs.length > 0 ? Math.max(...legs.map((l) => l.ampCnyG)) : null

  await prisma.swingWindowSnapshot.upsert({
    where: {
      fromTs_toTs_minAmpCnyG: {
        fromTs: BigInt(fromTs),
        toTs: BigInt(toTs),
        minAmpCnyG
      }
    },
    create: {
      fromTs: BigInt(fromTs),
      toTs: BigInt(toTs),
      minAmpCnyG,
      legCount: legs.length,
      maxAmpCnyG,
      totalAmpCnyG,
      fx
    },
    update: {
      legCount: legs.length,
      maxAmpCnyG,
      totalAmpCnyG,
      fx
    }
  })
}

export type SwingWindowSnapshotDto = {
  fromTs: number;
  toTs: number;
  minAmpCnyG: number;
  legCount: number;
  maxAmpCnyG: number | null;
  totalAmpCnyG: number | null;
  fx: number | null;
  computedAt: string;
};

export async function listSwingWindowSnapshots(opts?: {
  limit?: number;
}): Promise<SwingWindowSnapshotDto[]> {
  const limit = Math.min(100, Math.max(1, opts?.limit ?? 30))
  const rows = await prisma.swingWindowSnapshot.findMany({
    orderBy: { computedAt: 'desc' },
    take: limit
  })
  return rows.map((r) => ({
    fromTs: Number(r.fromTs),
    toTs: Number(r.toTs),
    minAmpCnyG: r.minAmpCnyG,
    legCount: r.legCount,
    maxAmpCnyG: r.maxAmpCnyG,
    totalAmpCnyG: r.totalAmpCnyG,
    fx: r.fx,
    computedAt: r.computedAt.toISOString()
  }))
}
