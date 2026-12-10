import { FETCH_TIMEOUT_MS, goldSpotStaleMs } from '../config'
import { logger } from '../logger'

export type GoldSpotRow = {
  usd: number;
  source: string;
  sourceUpdatedAt?: string;
};

async function fetchJson(
  url: string,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<unknown> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'wishufree-gold-server/1.0',
      Accept: 'application/json'
    },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export function goldApiSnapshotLagMs(
  sourceUpdatedAt: string | undefined,
  refTs = Date.now()
): number | null {
  if (!sourceUpdatedAt?.trim()) return null
  const at = Date.parse(sourceUpdatedAt.trim())
  if (!Number.isFinite(at)) return null
  return Math.max(0, refTs - at)
}

export function isGoldApiSnapshotStale(
  sourceUpdatedAt: string | undefined,
  maxLagMs = goldSpotStaleMs
): boolean {
  const lag = goldApiSnapshotLagMs(sourceUpdatedAt)
  return lag != null && lag > maxLagMs
}

export type GoldApiProbe =
  | { ok: true; usd: number; sourceUpdatedAt?: string }
  | {
      ok: false;
      reason: 'fetch' | 'no_price' | 'stale';
      sourceUpdatedAt?: string;
    };

export async function probeGoldSpotGoldApi(): Promise<GoldApiProbe> {
  try {
    const data = (await fetchJson('https://api.gold-api.com/price/XAU')) as {
      price?: number;
      updatedAt?: string;
      updatedAtReadable?: string;
    }
    const price = Number(data?.price)
    const sourceUpdatedAt = data.updatedAt || data.updatedAtReadable
    if (!(price > 0)) {
      logger.warn('gold-api: no price')
      return { ok: false, reason: 'no_price', sourceUpdatedAt }
    }
    if (isGoldApiSnapshotStale(sourceUpdatedAt)) {
      logger.warn('gold-api: stale snapshot', {
        sourceUpdatedAt,
        lagMs: goldApiSnapshotLagMs(sourceUpdatedAt)
      })
      return { ok: false, reason: 'stale', sourceUpdatedAt }
    }
    return { ok: true, usd: price, sourceUpdatedAt }
  } catch (err) {
    logger.warn('gold-api failed', err)
    return { ok: false, reason: 'fetch' }
  }
}

export async function fetchGoldSpotXaus(): Promise<GoldSpotRow> {
  const data = (await fetchJson(
    'https://xaus.com/api/v1/spot?currency=USD&unit=oz&compact=1'
  )) as {
    spot_usd_oz?: number;
    xau?: { price?: number };
    updated_at?: string;
    price_as_of?: string;
    stale?: boolean;
  }
  const usd = Number(data.spot_usd_oz ?? data.xau?.price)
  if (!(usd > 0)) throw new Error('xaus: 无价格')
  const sourceUpdatedAt = data.updated_at || data.price_as_of
  if (data.stale === true) {
    logger.warn('xaus: response flagged stale', { sourceUpdatedAt })
  }
  return {
    usd,
    source: 'xaus',
    sourceUpdatedAt
  }
}
