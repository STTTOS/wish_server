/**
 * 正向波段检测（与 london-gold packages/gold-core/src/swingRanges.ts 对齐）。
 * 服务端独立拷贝：部署机不依赖 monorepo gold-core。
 */
import { OZ_TO_G } from '../config'

const HOUR_MS = 60 * 60 * 1000

export const DEFAULT_SWING_MIN_AMP_CNY_G = 12
export const DEFAULT_SWING_MIN_AMP_FLOOR_CNY_G = 10
export const DEFAULT_SWING_PULLBACK_FRAC = 1

export type SwingUsdHourBar = {
  ts: number;
  low: number;
  high: number;
};

export type SwingRangeLeg = {
  fromTs: number;
  toTs: number;
  lowUsdOz: number;
  highUsdOz: number;
  lowCnyG: number;
  highCnyG: number;
  ampCnyG: number;
};

function cnyPerGramFromUsdOz(usdOz: number, usdCny: number): number {
  return (usdOz * usdCny) / OZ_TO_G
}

type Pivot = {
  i: number;
  kind: 'low' | 'high';
  usd: number;
  cny: number;
  ts: number;
};

function buildPivots(
  bars: SwingUsdHourBar[],
  lows: number[],
  highs: number[]
): Pivot[] {
  const raw: Pivot[] = []
  for (let i = 1; i < bars.length - 1; i++) {
    const isLow = lows[i]! <= lows[i - 1]! && lows[i]! <= lows[i + 1]!
    const isHigh = highs[i]! >= highs[i - 1]! && highs[i]! >= highs[i + 1]!
    if (isLow && !isHigh) {
      raw.push({
        i,
        kind: 'low',
        usd: bars[i]!.low,
        cny: lows[i]!,
        ts: bars[i]!.ts
      })
    } else if (isHigh && !isLow) {
      raw.push({
        i,
        kind: 'high',
        usd: bars[i]!.high,
        cny: highs[i]!,
        ts: bars[i]!.ts
      })
    }
  }

  const pivots: Pivot[] = []
  for (const p of raw) {
    const last = pivots[pivots.length - 1]
    if (!last || last.kind !== p.kind) {
      pivots.push(p)
      continue
    }
    if (p.kind === 'low' && p.cny < last.cny) pivots[pivots.length - 1] = p
    if (p.kind === 'high' && p.cny > last.cny) pivots[pivots.length - 1] = p
  }
  while (pivots.length > 0 && pivots[0]!.kind !== 'low') pivots.shift()
  return pivots
}

function legFrom(
  bars: SwingUsdHourBar[],
  lows: number[],
  highs: number[],
  loI: number,
  hiI: number
): SwingRangeLeg | null {
  if (hiI <= loI) return null
  const amp = highs[hiI]! - lows[loI]!
  if (!(amp > 0)) return null
  return {
    fromTs: bars[loI]!.ts,
    toTs: bars[hiI]!.ts + HOUR_MS - 1,
    lowUsdOz: bars[loI]!.low,
    highUsdOz: bars[hiI]!.high,
    lowCnyG: lows[loI]!,
    highCnyG: highs[hiI]!,
    ampCnyG: amp
  }
}

function argmaxHigh(
  highs: number[],
  fromI: number,
  toIInclusive: number
): number {
  let hiI = fromI
  for (let k = fromI + 1; k <= toIInclusive; k++) {
    if (highs[k]! > highs[hiI]!) hiI = k
  }
  return hiI
}

type LowChoice = {
  hiI: number;
  amp: number;
  next: number | null;
};

export function detectPositiveSwingRanges(
  bars: SwingUsdHourBar[],
  fx: number,
  opts?: { minAmpCnyG?: number; pullbackMinCnyG?: number }
): SwingRangeLeg[] {
  const minAmp = opts?.minAmpCnyG ?? DEFAULT_SWING_MIN_AMP_CNY_G
  const pullbackMin =
    opts?.pullbackMinCnyG ?? minAmp * DEFAULT_SWING_PULLBACK_FRAC
  if (!(fx > 0) || bars.length < 3 || !(minAmp > 0)) return []

  const lows = bars.map((b) => cnyPerGramFromUsdOz(b.low, fx))
  const highs = bars.map((b) => cnyPerGramFromUsdOz(b.high, fx))
  const pivots = buildPivots(bars, lows, highs)
  const lowPivots = pivots.filter((p) => p.kind === 'low')
  if (lowPivots.length === 0) return []

  const n = lowPivots.length
  const dp = new Array<number>(n).fill(0)
  const choice: Array<LowChoice | null> = new Array(n).fill(null)

  for (let i = n - 1; i >= 0; i--) {
    const loI = lowPivots[i]!.i
    let best = 0
    let bestChoice: LowChoice | null = null

    let mergeEndI = bars.length - 1
    let deeperJ: number | null = null
    for (let j = i + 1; j < n; j++) {
      if (lowPivots[j]!.cny < lowPivots[i]!.cny) {
        mergeEndI = lowPivots[j]!.i
        deeperJ = j
        break
      }
    }
    const mergeHi = argmaxHigh(highs, loI, mergeEndI)
    const mergeAmp = highs[mergeHi]! - lows[loI]!
    if (mergeAmp > minAmp && mergeHi > loI) {
      let next: number | null = deeperJ
      if (next == null) {
        for (let j = i + 1; j < n; j++) {
          if (lowPivots[j]!.i > mergeHi) {
            next = j
            break
          }
        }
      }
      const total = mergeAmp + (next != null ? dp[next]! : 0)
      if (total > best) {
        best = total
        bestChoice = { hiI: mergeHi, amp: mergeAmp, next }
      }
    }

    for (let j = i + 1; j < n; j++) {
      const loJ = lowPivots[j]!.i
      if (loJ <= loI + 1) continue
      const hiI = argmaxHigh(highs, loI, loJ - 1)
      if (hiI <= loI) continue
      const amp1 = highs[hiI]! - lows[loI]!
      const pullback = highs[hiI]! - lows[loJ]!
      if (!(amp1 > minAmp)) continue
      if (!(pullback >= pullbackMin)) continue
      const total = amp1 + dp[j]!
      if (total > best) {
        best = total
        bestChoice = { hiI, amp: amp1, next: j }
      }
    }

    dp[i] = best
    choice[i] = bestChoice
  }

  let start = 0
  for (let i = 1; i < n; i++) {
    if (dp[i]! > dp[start]!) start = i
  }
  if (dp[start]! <= 0) return []

  const legs: SwingRangeLeg[] = []
  let i: number | null = start
  const guard = n + 2
  let steps = 0
  while (i != null && steps++ < guard) {
    const idx: number = i
    const ch: LowChoice | null = choice[idx] ?? null
    if (!ch) break
    const leg = legFrom(bars, lows, highs, lowPivots[idx]!.i, ch.hiI)
    if (leg && leg.ampCnyG > minAmp) legs.push(leg)
    i = ch.next
  }

  return legs.sort((a, b) => a.fromTs - b.fromTs)
}
