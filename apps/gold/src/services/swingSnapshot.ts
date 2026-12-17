import prisma from '../models'

import type { SwingRangeLeg } from './swingFeatures'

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
