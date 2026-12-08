import type { ActionType } from '@prisma/texas-client'
import type { TexasEventContext } from './texasEventContext'
import type { Player, RankCategory, RankSignature } from 'texas-poker-core'
import type {
  WsMatchOverview,
  WsRunoutRunSeatRank
} from '@wishufree/texas-ws-contract'

import { Prisma } from '@prisma/texas-client'
import {
  TexasError,
  isFatalTexasErrorCode,
  type TexasDomainEvent
} from 'texas-poker-core'

import { logger } from '../../../../logger'
import { gameRuntimeRegistry } from '../runtimeRegistry'
import { withRoomEventDrainLock } from './roomEventDrainLock'
import { getTexasEventContextForRoom } from './texasEventContext'
import { appendMatchDomainEventTape } from './matchDomainEventTape'
import { squidGameConfig } from '../../../../utils/squidGameConfig'
import { CUSTOM_27O_REWARD_TIERS } from '../../../../constants/game'
import { gameRuntimeConfig } from '../../../../utils/gameRuntimeConfig'
import { fetchMatchOverviewForRoom } from '../matchOverviewAggregation'
import { handleFatalTexasEngineError } from './handleFatalTexasEngineError'
import { ensureAchievementMailsByRank } from '../../../../services/mailReward'
import { squidReportingWagerGap } from '../../../../squid/squidSettlementReporting'
import { projectDisciplineForHandSafe } from '../../../../discipline/projectFromHand'
import { isSquidRoundBlockingWatcherSeat } from '../../../../squid/squidBetweenHands'
import { scoreDisciplineForHandSafe } from '../../../../discipline/scoreProjectedHand'
import { maybeStartNextHandCountdown } from '../../../../gameRuntime/nextHandCountdown'
import { resolveHonorRankCategories } from '../../../../styleStats/honorRankCategories'
import { applySquidEffectsAtHandEnd } from '../../../../squid/squidHandEndOrchestration'
import { applyStyleStatsForHandSafe } from '../../../../styleStats/applyStyleStatsForHand'
import { resolveSquidSettlementPlayers } from '../../../../squid/resolveSquidSettlementPlayers'
import {
  clearPlayerTurnTimeout,
  schedulePlayerTurnTimeout
} from './playerTurnTimeoutScheduler'
import {
  cancelNextHandCountdown,
  unregisterNextHandHooks
} from '../../../../gameRuntime/nextHandCountdown'
import prisma, {
  match,
  betRecord,
  roomMember,
  room as roomModel,
  matchStageTimeRecord
} from '../../../../models'
import {
  clearRunoutConsentSession,
  setRunoutConsentFinalizer,
  startRunoutConsentSession
} from './runoutConsentSession'
import {
  getRoomSquidRound,
  toWsSquidRoundSnapshot,
  markSquidRoundIdleAfterSettle
} from '../../../../squid/roomSquidRuntime'
import {
  computeRunWagers,
  runAwardsFromPoolMaps,
  mapsFromStoredRunAwards,
  normalizeStoredRunAwards
} from './runoutSettleAwards'

function sleep(ms: number): Promise<void> {
  return ms <= 0 ? Promise.resolve() : new Promise((r) => setTimeout(r, ms))
}

/** 当前摊牌评估表 → 仍在局内各座本跑牌力（须先 `evaluateRunoutBoard`）。 */
function collectStillInRunoutSeats(
  texas: TexasEventContext['texas']
): WsRunoutRunSeatRank[] {
  return texas.dealer.getPlayersStillInGame().map((pl) => {
    const ev = texas.controller.getShowdownEvalForPlayer(pl)
    return {
      userId: pl.getUserInfo().id,
      ...(ev?.rankCategory != null
        ? { rankCategory: ev.rankCategory as RankCategory }
        : {}),
      ...(ev?.rankSignature != null
        ? { rankSignature: ev.rankSignature as RankSignature }
        : {})
    }
  })
}

/**
 * 某跑 seats：优先中途 `runout-run-result` 缓存；缺则按该跑公牌现算。
 * 调用方若现算了非第一跑，应再 `evaluateRunoutBoard(1)` 恢复终局落库用的席位牌力。
 */
function resolveSeatsForSettlementRun(
  ctx: TexasEventContext,
  runIndex: 1 | 2
): WsRunoutRunSeatRank[] {
  const cached = gameRuntimeRegistry
    .getRunoutRunResults(ctx.roomKey)
    .find((r) => r.runIndex === runIndex)?.seats
  if (Array.isArray(cached) && cached.length > 0) {
    return cached.map((s) => ({
      userId: s.userId,
      ...(s.rankCategory != null ? { rankCategory: s.rankCategory } : {}),
      ...(s.rankSignature != null
        ? { rankSignature: s.rankSignature as RankSignature }
        : {})
    }))
  }
  ctx.texas.controller.evaluateRunoutBoard(runIndex)
  return collectStillInRunoutSeats(ctx.texas)
}

/** 按指定跑公牌比牌，取仍在摊牌中的赢家（平分时多人）；牌力以 Core `evaluateRunoutBoard` 为准。 */
async function notifyRunoutBoardWinners(
  ctx: TexasEventContext,
  matchId: number,
  runIndex: 1 | 2
): Promise<void> {
  const { texas, roomKey, wsGateway } = ctx
  try {
    const evaluated = texas.controller.evaluateRunoutBoard(runIndex)
    const userIds = evaluated.winnerUserIds
    if (userIds.length === 0) return
    const seatedById = new Map(
      texas.dealer.players.map((p) => [p.getUserInfo().id, p] as const)
    )
    const bestPokes = userIds
      .map((id) => {
        const pl = seatedById.get(id)
        if (pl == null) return null
        const ev = texas.controller.getShowdownEvalForPlayer(pl)
        const five = ev?.bestFiveCards
        return Array.isArray(five) && five.length > 0 ? five : null
      })
      .filter((row): row is NonNullable<typeof row> => row != null)
    const seats = collectStillInRunoutSeats(texas)
    const rows = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        avatarKey: true
      }
    })
    const byId = new Map(rows.map((r) => [r.id, r]))
    const payload = {
      matchId,
      runIndex,
      ...(evaluated.bestRankCategory != null
        ? { bestRankCategory: evaluated.bestRankCategory }
        : {}),
      ...(evaluated.bestRankSignature != null
        ? {
            bestRankSignature: evaluated.bestRankSignature as RankSignature
          }
        : {}),
      ...(bestPokes.length > 0 ? { bestPokes } : {}),
      ...(seats.length > 0 ? { seats } : {}),
      winners: userIds.map((id) => {
        const row = byId.get(id)
        const info = seatedById.get(id)?.getUserInfo()
        return {
          userId: id,
          name: row?.name ?? info?.name ?? `玩家${id}`,
          avatarUrl: row?.avatarUrl ?? null,
          avatarKey: row?.avatarKey ?? 'cartoon/default'
        }
      })
    }
    gameRuntimeRegistry.setRunoutRunResult(roomKey, payload)
    wsGateway.notifyRunoutRunResult(roomKey, payload)
  } catch (err) {
    logger.error(
      `[runout] notifyRunoutBoardWinners failed matchId=${matchId} run=${runIndex}`,
      err
    )
  }
}

/** 较新 core 的 `HandEnded` 含 `bestRankSignature`；兼容依赖包类型尚未升级的情况。 */
function bestRankSignatureFromHandEnded(
  payload: Extract<TexasDomainEvent, { type: 'HandEnded' }>['payload']
): RankSignature | null {
  const v = (payload as { bestRankSignature?: string }).bestRankSignature
  if (v == null) return null
  const trimmed = String(v).trim()
  return trimmed ? (trimmed as RankSignature) : null
}

const OFFLINE_TURN_THINKING_TIME_MS = 5000
const OFFLINE_RECONNECT_GRACE_HANDS = 2

function isSevenTwoOffsuit(handPokes: string[]): boolean {
  if (handPokes.length !== 2) return false
  const [a, b] = handPokes
  if (a.length < 2 || b.length < 2) return false
  const suitA = a[0]
  const rankA = a.slice(1)
  const suitB = b[0]
  const rankB = b.slice(1)
  if (suitA === suitB) return false
  return (rankA === '2' && rankB === '7') || (rankA === '7' && rankB === '2')
}

function resolve27oRewardChips(initialChips: number, bb: number): number {
  if (bb <= 0) return 0
  const bbDepth = initialChips / bb
  for (const tier of CUSTOM_27O_REWARD_TIERS) {
    if (bbDepth >= tier.minBbDepth) return tier.rewardBb * bb
  }
  return (
    CUSTOM_27O_REWARD_TIERS[CUSTOM_27O_REWARD_TIERS.length - 1]!.rewardBb * bb
  )
}

function applySevenTwoOffsuitBonusAtGameEnd(params: {
  seatedPlayers: Player[]
  rewardChipsPerPayer: number
  outcome: 'showdown' | 'fold_win'
}): {
  paidByUserId: Map<number, number>
  receivedByUserId: Map<number, number>
} {
  const paidByUserId = new Map<number, number>()
  const receivedByUserId = new Map<number, number>()
  const rewardChips = Math.max(0, Math.floor(params.rewardChipsPerPayer))
  if (rewardChips <= 0) return { paidByUserId, receivedByUserId }

  const activePlayers = params.seatedPlayers.filter(
    (player) => player.getStatus() !== 'out'
  )
  let winners: Player[] = []
  if (params.outcome === 'fold_win') {
    const [soleWinner] = activePlayers
    if (
      activePlayers.length === 1 &&
      soleWinner &&
      isSevenTwoOffsuit(soleWinner.getHandPokes())
    ) {
      winners = [soleWinner]
    }
  } else {
    const maxRankStrength = activePlayers.reduce(
      (max, player) => Math.max(max, player.rankStrength),
      Number.NEGATIVE_INFINITY
    )
    const atMaxRank = activePlayers.filter(
      (player) => player.rankStrength === maxRankStrength
    )
    /** 摊牌：仅唯一最大牌力者可拿 27o 奖励；平分底池（多人并列最大）则不触发 */
    if (atMaxRank.length === 1) {
      const uniqueBest = atMaxRank[0]!
      if (isSevenTwoOffsuit(uniqueBest.getHandPokes())) {
        winners = [uniqueBest]
      }
    }
  }
  if (winners.length === 0) return { paidByUserId, receivedByUserId }

  const winnerIdSet = new Set(winners.map((x) => x.getUserInfo().id))
  const payers = params.seatedPlayers.filter(
    (player) => !winnerIdSet.has(player.getUserInfo().id)
  )
  if (payers.length === 0) return { paidByUserId, receivedByUserId }

  let collected = 0
  for (const payer of payers) {
    const userId = payer.getUserInfo().id
    const paid = Math.min(rewardChips, Math.max(0, Math.floor(payer.balance)))
    if (paid <= 0) continue
    payer.balance -= paid
    payer.wager -= paid
    collected += paid
    paidByUserId.set(userId, (paidByUserId.get(userId) ?? 0) + paid)
  }
  if (collected <= 0) return { paidByUserId, receivedByUserId }

  const baseShare = Math.floor(collected / winners.length)
  const remainder = collected % winners.length
  for (const winner of winners) {
    const userId = winner.getUserInfo().id
    winner.balance += baseShare
    winner.wager += baseShare
    receivedByUserId.set(
      userId,
      (receivedByUserId.get(userId) ?? 0) + baseShare
    )
  }
  if (remainder > 0) {
    const luckyIdx = Math.floor(Math.random() * winners.length)
    const lucky = winners[luckyIdx]!
    const luckyUserId = lucky.getUserInfo().id
    lucky.balance += remainder
    lucky.wager += remainder
    receivedByUserId.set(
      luckyUserId,
      (receivedByUserId.get(luckyUserId) ?? 0) + remainder
    )
  }
  return { paidByUserId, receivedByUserId }
}

/**
 * 结算「离线在座玩家宽限策略」。
 *
 * 调用时机：
 * - 仅在每手 HandEnded 结尾调用一次（不在手内调用），按「手」累计离线宽限计数。
 *
 * 规则：
 * - 只统计 `on-set` 玩家（观战不参与对局离线治理）。
 * - 玩家在线则清零其离线手数；离线则 +1。
 * - 达到阈值（当前为 2 手）后：从 roomMember 与桌上移除，并对被踢用户单播 `player-quit-game`（`reason: offline_grace`）。
 * - 若移除后房间无成员：关闭房间并销毁运行时。
 *
 * 返回值：
 * - `{ roomClosed: true }` 表示已关闭房间，调用方应立即结束后续开新手流程。
 * - `kickedUserIds`：本回合因离线宽限被摘座并删成员的用户（用于随后补发 `game-table-roster`）。
 */
async function settleOfflineSeatGrace(
  ctx: TexasEventContext
): Promise<{ roomClosed: boolean; kickedUserIds: number[] }> {
  const { texas, roomId, roomKey, wsGateway } = ctx
  const onSeatPlayers = texas.room.getPlayersBySeatStatus('on-set')
  if (onSeatPlayers.length === 0)
    return { roomClosed: false, kickedUserIds: [] }

  const toKick: number[] = []
  for (const player of onSeatPlayers) {
    const uid = player.getUserInfo().id
    if (gameRuntimeRegistry.isUserOffline(roomKey, uid)) {
      const handCount = gameRuntimeRegistry.bumpOfflineHandCount(roomKey, uid)
      if (handCount >= OFFLINE_RECONNECT_GRACE_HANDS) {
        toKick.push(uid)
      }
    } else {
      gameRuntimeRegistry.resetOfflineHandCount(roomKey, uid)
    }
  }

  if (toKick.length === 0) return { roomClosed: false, kickedUserIds: [] }

  const txResult = await prisma.$transaction(async (tx) => {
    await tx.roomMember.deleteMany({
      where: { roomId, userId: { in: toKick } }
    })
    const memberCount = await tx.roomMember.count({ where: { roomId } })
    if (memberCount === 0) {
      await tx.room.update({
        where: { id: roomId },
        data: {
          deletedAt: new Date(),
          activeOwnerId: null,
          activeCode: null
        }
      })
    }
    return { memberCount }
  })

  for (const uid of toKick) {
    gameRuntimeRegistry.clearConnectionTracking(roomKey, uid)
    gameRuntimeRegistry.cancelQueuedLeave(roomKey, uid)
    try {
      if (texas.room.has(uid)) texas.room.removeById(uid)
    } catch (e) {
      logger.warn(
        `[offline-grace] removeById failed roomId=${roomId} userId=${uid}`,
        e
      )
    }
    wsGateway.notifyPlayerQuitGame(roomKey, {
      roomId,
      userId: uid,
      reason: 'offline_grace'
    })
  }

  if (txResult.memberCount === 0) {
    cancelNextHandCountdown(roomId)
    unregisterNextHandHooks(roomId)
    wsGateway.notifyGameRoomClosed(roomKey, {
      roomId,
      reason: 'insufficient_players'
    })
    wsGateway.broadcastRoomListRoomDeleted(roomId)
    gameRuntimeRegistry.destroyRuntime(roomKey)
    return { roomClosed: true, kickedUserIds: toKick }
  }

  wsGateway.broadcastRoomListMemberCountChanged({
    roomId,
    memberCount: txResult.memberCount
  })
  return { roomClosed: false, kickedUserIds: toKick }
}

/** Append-only 领域事件磁带，供回放；`createdAt` 由 DB 默认即可推算思考间隔 */
async function appendMatchDomainEventTapeFromCtx(
  ctx: TexasEventContext,
  e: TexasDomainEvent
): Promise<void> {
  const matchId = ctx.getRuntime().currentMatchId
  if (matchId == null) return
  try {
    await appendMatchDomainEventTape({
      matchId,
      roomId: ctx.roomId,
      event: e
    })
  } catch (err) {
    logger.warn('[MatchDomainEvent] append failed', err)
  }
}

export async function interpretTexasDomainEvents(
  ctx: TexasEventContext,
  events: readonly TexasDomainEvent[]
): Promise<void> {
  for (const ev of events) {
    await processTexasDomainEvent(ctx, ev)
  }
}

function rankSignatureForDb(player: Player): string | null {
  const sig = player.rankSignature
  if (sig == null) return null
  if (typeof sig === 'string') return sig
  return JSON.stringify(sig)
}

function rankSignatureForWs(player: Player): RankSignature | undefined {
  const sig = player.rankSignature
  if (sig == null) return undefined
  if (typeof sig === 'string') return sig as RankSignature
  return undefined
}

async function flushEventsAfterSettle(ctx: TexasEventContext): Promise<void> {
  for (;;) {
    const batch = ctx.texas.drainDomainEvents()
    if (batch.length === 0) break
    for (const ev of batch) {
      if (ev.type === 'HandEnded') {
        logger.warn('[texas domain] ignoring nested HandEnded after settle')
        continue
      }
      await processTexasDomainEvent(ctx, ev)
    }
  }
}

async function handleHandEnded(
  ctx: TexasEventContext,
  e: Extract<TexasDomainEvent, { type: 'HandEnded' }>
): Promise<void> {
  const { texas, roomId, roomKey, wsGateway, getRuntime } = ctx
  const p = e.payload

  clearPlayerTurnTimeout(roomKey)

  gameRuntimeRegistry.clearRunoutHandsRevealed(roomKey)
  // 勿过早 clearRunoutRunResults：落库 `settlementRuns[].seats` 优先复用中途缓存

  try {
    const gameEndAt = new Date()
    const currentMatchId = getRuntime().currentMatchId
    if (currentMatchId == null) {
      logger.error('HandEnded skipped: currentMatchId is null')
      gameRuntimeRegistry.clearRunoutRunResults(roomKey)
      return
    }

    // 仍有一条街的 endAt 未写（例如跑马路未为后续亮牌街建表）：只闭合「最新一条」仍为 null 的时间轴
    const openStageRow = await matchStageTimeRecord.findFirst({
      where: { matchId: currentMatchId, endAt: null },
      orderBy: [{ startAt: 'desc' }, { id: 'desc' }]
    })
    if (openStageRow) {
      await matchStageTimeRecord.update({
        where: { id: openStageRow.id },
        data: { endAt: gameEndAt }
      })
    }

    const settleEvents = texas.settle()
    await interpretTexasDomainEvents(ctx, settleEvents)
    await flushEventsAfterSettle(ctx)

    const seated = texas.room.getPlayersBySeatStatus('on-set')
    const roomRule = await roomModel.findUnique({
      where: { id: roomId },
      select: {
        sevenTwoBonusEnabled: true,
        squidGameEnabled: true,
        initialChips: true,
        lowestBetAmount: true
      }
    })
    let sevenTwoBonusByUserId: {
      paidByUserId: Map<number, number>
      receivedByUserId: Map<number, number>
    } = {
      paidByUserId: new Map<number, number>(),
      receivedByUserId: new Map<number, number>()
    }
    if (roomRule?.sevenTwoBonusEnabled) {
      const rewardChips = resolve27oRewardChips(
        roomRule.initialChips,
        roomRule.lowestBetAmount
      )
      sevenTwoBonusByUserId = applySevenTwoOffsuitBonusAtGameEnd({
        seatedPlayers: seated,
        rewardChipsPerPayer: rewardChips,
        outcome: p.outcome
      })
    }

    const squidEnabled = roomRule?.squidGameEnabled === true
    const squidCfg = squidGameConfig.getSnapshot()
    const squidRoundAtHandEnd = getRoomSquidRound(roomId)
    const squidHandEffects = squidEnabled
      ? applySquidEffectsAtHandEnd({
          roomId,
          seatedPlayersInHand: seated,
          settlementPlayers: resolveSquidSettlementPlayers(
            texas,
            squidRoundAtHandEnd?.participantUserIds ?? []
          ),
          handPayload: p,
          penaltyBb: squidCfg.squidPenaltyBb,
          bigBlind: roomRule?.lowestBetAmount ?? 1
        })
      : null

    const sevenTwoAutoShownUserIds = new Set<number>(
      Array.from(sevenTwoBonusByUserId.receivedByUserId.keys())
    )
    if (squidHandEffects?.squidAutoShownUserId != null) {
      sevenTwoAutoShownUserIds.add(squidHandEffects.squidAutoShownUserId)
    }
    const sortedSeated = [...seated].sort((a, b) => {
      const aFold = a.getStatus() === 'out'
      const bFold = b.getStatus() === 'out'
      if (aFold !== bFold) return aFold ? 1 : -1
      if (aFold && bFold) return b.wager - a.wager
      if (b.rankStrength !== a.rankStrength) {
        return b.rankStrength - a.rankStrength
      }
      return b.wager - a.wager
    })

    const unfoldedOnSetCount = seated.filter(
      (x) => x.getStatus() !== 'out'
    ).length

    const seatedUserIds = sortedSeated.map((pl) => pl.getUserInfo().id)
    const seatedUsers =
      seatedUserIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: seatedUserIds } },
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              avatarKey: true,
              pokerBackgroundKey: true
            }
          })
        : []
    const seatedProfileByUserId = new Map(
      seatedUsers.map((u) => [
        u.id,
        {
          name: u.name,
          avatarUrl: u.avatarUrl,
          avatarKey: u.avatarKey,
          pokerBackgroundKey: u.pokerBackgroundKey
        }
      ])
    )

    const totalBetAmount = texas.pool.totalAmount
    const runCount = (p.runCount ?? 1) as 1 | 2
    // 权威：PotAwarded.runAllocations；旧 core 无该字段时回退 pool.runAwards
    const potAwardedEv = settleEvents.find((e) => e.type === 'PotAwarded')
    const runAllocationsFromEvent =
      potAwardedEv?.type === 'PotAwarded'
        ? potAwardedEv.payload.runAllocations
        : undefined
    const storedRunAwards =
      runCount === 2
        ? normalizeStoredRunAwards(runAllocationsFromEvent) ??
          runAwardsFromPoolMaps(texas.pool.runAwards ?? null)
        : null
    const poolRunAwards = mapsFromStoredRunAwards(storedRunAwards)

    const buildSettleListForViewer = (viewerUserId: number) =>
      sortedSeated.map((pl) => {
        const userId = pl.getUserInfo().id
        const profile = seatedProfileByUserId.get(userId)
        const isFold = pl.getStatus() === 'out'
        let handPokes = pl.getHandPokes()
        const hideHoleFromViewer =
          viewerUserId !== userId && (isFold || !p.showHandPokes)
        if (hideHoleFromViewer) {
          handPokes = []
        }
        const runWagers =
          poolRunAwards != null
            ? computeRunWagers({
                userId,
                totalBetAmount: Math.round(pl.totalBetAmount ?? 0),
                potTotal: totalBetAmount,
                runAwards: poolRunAwards
              })
            : undefined
        return {
          userId,
          name: profile?.name ?? pl.getUserInfo().name ?? `玩家${userId}`,
          avatarUrl: profile?.avatarUrl ?? null,
          avatarKey: profile?.avatarKey ?? 'cartoon/default',
          pokerBackgroundKey: profile?.pokerBackgroundKey ?? 'default',
          balance: pl.balance,
          // 局内座位徽章：引擎牌局净额（不含鱿鱼）；落库/总览 wager 另加理想鱿鱼净额
          wager: pl.wager,
          ...(runWagers != null ? { runWagers } : {}),
          sevenTwoBonusPaid:
            sevenTwoBonusByUserId.paidByUserId.get(userId) ?? 0,
          sevenTwoBonusReceived:
            sevenTwoBonusByUserId.receivedByUserId.get(userId) ?? 0,
          ...(squidEnabled
            ? {
                squidSettlePaid:
                  squidHandEffects?.squidSettlePaid.get(userId) ?? 0,
                squidSettleReceived:
                  squidHandEffects?.squidSettleReceived.get(userId) ?? 0
              }
            : {}),
          isAllIn: pl.getStatus() === 'allIn',
          isFold,
          canVoluntaryShowHand:
            (isFold || unfoldedOnSetCount === 1) &&
            !sevenTwoAutoShownUserIds.has(userId),
          handPokes,
          ...(hideHoleFromViewer
            ? {
                rankStrength: 0,
                rankCategory: undefined,
                rankSignature: undefined
              }
            : {
                rankStrength: pl.rankStrength,
                rankCategory: pl.rankCategory,
                rankSignature: rankSignatureForWs(pl)
              })
        }
      })

    const run2Board =
      runCount === 2 && p.runs?.[1]?.boardPokes ? p.runs[1].boardPokes : null
    const settlementRunsPayload =
      p.runs == null
        ? null
        : p.runs.map((run, idx) => {
            const runIndex = (run.runIndex === 2 ? 2 : 1) as 1 | 2
            const seats =
              runCount === 2 ? resolveSeatsForSettlementRun(ctx, runIndex) : []
            return {
              ...run,
              awards: storedRunAwards?.[idx] ?? [],
              ...(seats.length > 0 ? { seats } : {})
            }
          })
    // 现算 seats 可能切到第二跑评估表；与 core HandEnded 一致，落库前回到第一跑
    if (runCount === 2 && p.runs != null) {
      texas.controller.evaluateRunoutBoard(1)
    }
    gameRuntimeRegistry.clearRunoutRunResults(roomKey)
    await match.update({
      where: { id: currentMatchId },
      data: {
        commonPokes: p.pokesRevealed,
        commonPokesRun2:
          run2Board == null
            ? Prisma.JsonNull
            : (run2Board as Prisma.InputJsonValue),
        runCount,
        settlementRuns:
          settlementRunsPayload == null
            ? Prisma.JsonNull
            : (settlementRunsPayload as unknown as Prisma.InputJsonValue),
        bestRankCategory: p.bestRankCategory,
        bestRankSignature: bestRankSignatureFromHandEnded(p),
        endedAt: gameEndAt,
        boardThroughStage: p.endStage,
        bestPokes: p.bestPokes,
        totalBetAmount
      }
    })

    await prisma.$transaction(async (tx) => {
      for (const pl of seated) {
        const userId = pl.getUserInfo().id
        const isFold = pl.getStatus() === 'out'
        const isAllIn = pl.getStatus() === 'allIn'
        let wagerForRecord = pl.wager
        if (squidHandEffects?.roundEnded) {
          wagerForRecord =
            pl.wager +
            squidReportingWagerGap({
              userId,
              reportingPaid: squidHandEffects.squidSettlePaid,
              reportingReceived: squidHandEffects.squidSettleReceived,
              chipPaid: squidHandEffects.squidChipSettlePaid,
              chipReceived: squidHandEffects.squidChipSettleReceived
            })
        }
        const settleFields = {
          wager: wagerForRecord,
          rankCategory: pl.rankCategory ?? null,
          rankSignature: rankSignatureForDb(pl),
          rankStrength: pl.rankStrength,
          totalBetAmount: Math.round(pl.totalBetAmount ?? 0),
          isFold,
          isAllIn,
          balanceAfterHand: Math.round(pl.balance),
          sevenTwoBonusPaid:
            sevenTwoBonusByUserId.paidByUserId.get(userId) ?? 0,
          sevenTwoBonusReceived:
            sevenTwoBonusByUserId.receivedByUserId.get(userId) ?? 0,
          squidSettlePaid: squidHandEffects?.squidSettlePaid.get(userId) ?? 0,
          squidSettleReceived:
            squidHandEffects?.squidSettleReceived.get(userId) ?? 0,
          voluntaryShowHandAt: sevenTwoAutoShownUserIds.has(userId)
            ? gameEndAt
            : null
        }
        try {
          await tx.playerMatchRecord.update({
            where: {
              matchId_userId: {
                matchId: currentMatchId,
                userId
              }
            },
            data: settleFields
          })
          // 双跑：两跑大牌均可解锁成就（幂等按 tier）
          const honorRanks = resolveHonorRankCategories({
            isFold,
            userId,
            fallbackRank: pl.rankCategory ?? null,
            handPokes: pl.getHandPokes(),
            runCount,
            commonPokes: p.pokesRevealed,
            commonPokesRun2: run2Board,
            settlementRuns: settlementRunsPayload
          })
          for (const rc of honorRanks) {
            await ensureAchievementMailsByRank(tx, userId, rc, isFold)
          }
        } catch (err) {
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === 'P2025'
          ) {
            logger.error(
              `[HandEnded] playerMatchRecord missing matchId=${currentMatchId} userId=${userId}`
            )
          } else {
            throw err
          }
        }
      }

      if (
        squidHandEffects?.roundEnded &&
        squidHandEffects.roundEndedSnapshot != null
      ) {
        const seatedIds = new Set(seated.map((pl) => pl.getUserInfo().id))
        for (const uid of squidHandEffects.roundEndedSnapshot
          .participantUserIds) {
          if (seatedIds.has(uid)) continue
          const squidSettlePaid = squidHandEffects.squidSettlePaid.get(uid) ?? 0
          const squidSettleReceived =
            squidHandEffects.squidSettleReceived.get(uid) ?? 0
          const reportingNet = squidSettleReceived - squidSettlePaid
          if (
            reportingNet === 0 &&
            squidSettlePaid === 0 &&
            squidSettleReceived === 0
          ) {
            continue
          }
          try {
            await tx.playerMatchRecord.upsert({
              where: {
                matchId_userId: {
                  matchId: currentMatchId,
                  userId: uid
                }
              },
              create: {
                matchId: currentMatchId,
                userId: uid,
                handPokes: [],
                wager: reportingNet,
                squidSettlePaid,
                squidSettleReceived
              },
              update: {
                squidSettlePaid,
                squidSettleReceived,
                wager: { increment: reportingNet }
              }
            })
          } catch (err) {
            logger.error(
              `[HandEnded] squid off-seat record failed matchId=${currentMatchId} userId=${uid}`,
              err
            )
            throw err
          }
        }
      }
    })

    await applyStyleStatsForHandSafe(currentMatchId)
    await projectDisciplineForHandSafe(currentMatchId)
    await scoreDisciplineForHandSafe(currentMatchId)

    let matchOverview: WsMatchOverview = {
      wagerList: [],
      billList: [],
      playerProfiles: []
    }
    try {
      matchOverview = await fetchMatchOverviewForRoom(roomId)
    } catch (overviewErr) {
      logger.error('[HandEnded] fetchMatchOverviewForRoom failed', overviewErr)
    }

    if (p.outcome === 'showdown') {
      // 二次跑马终局用独立 pacing；单次仍复用进街间隔
      const preGameEndMs =
        runCount === 2
          ? gameRuntimeConfig.getRunoutToGameEndDelayMs()
          : gameRuntimeConfig.getGameWsStageChangedDelayMs()
      await sleep(preGameEndMs)
    }

    clearRunoutConsentSession(roomKey)
    // 二次跑马：顶层 best* 只对应其中一跑，易误导；牌力看 runs[]，席位看 wager
    const dualRunout = runCount === 2
    const singleRunBestSignature = dualRunout
      ? null
      : bestRankSignatureFromHandEnded(p)
    wsGateway.notifyGameEndPerViewer(roomKey, (viewerUserId) => ({
      matchId: currentMatchId,
      settleList: buildSettleListForViewer(viewerUserId),
      matchOverview,
      boardThroughStage: p.endStage,
      ...(!dualRunout && p.bestRankCategory != null
        ? { bestRankCategory: p.bestRankCategory }
        : {}),
      ...(singleRunBestSignature != null
        ? { bestRankSignature: singleRunBestSignature }
        : {}),
      gameDuration: Math.floor(
        (gameEndAt.getTime() - getRuntime().matchStartedAt) / 1000
      ),
      bestPokes: dualRunout ? [] : p.bestPokes ?? [],
      totalBetAmount,
      runCount,
      ...(settlementRunsPayload != null
        ? {
            runs: settlementRunsPayload.map((r) => {
              const seats = (r as { seats?: WsRunoutRunSeatRank[] }).seats
              return {
                runIndex: r.runIndex,
                boardPokes: r.boardPokes,
                bestPokes: r.bestPokes,
                bestRankCategory: r.bestRankCategory,
                bestRankSignature: r.bestRankSignature,
                bestRankStrength: r.bestRankStrength,
                ...(r.winnerUserIds != null
                  ? { winnerUserIds: r.winnerUserIds }
                  : {}),
                ...(Array.isArray(seats) && seats.length > 0 ? { seats } : {})
              }
            })
          }
        : {})
    }))
    if (sevenTwoAutoShownUserIds.size > 0) {
      for (const userId of sevenTwoAutoShownUserIds) {
        const player = seated.find((x) => x.getUserInfo().id === userId)
        if (!player) continue
        wsGateway.notifyPlayerHandVoluntarilyShown(roomKey, {
          roomId,
          matchId: currentMatchId,
          userId,
          handPokes: player.getHandPokes(),
          rankCategory: player.rankCategory ?? null
        })
      }
    }

    if (squidHandEffects?.fishAwardedUserId != null) {
      const awardedId = squidHandEffects.fishAwardedUserId
      const afterAward = getRoomSquidRound(roomId)
      const fishCount = afterAward?.fishByUserId[awardedId] ?? 0
      wsGateway.notifySquidFishAwarded(roomKey, {
        roomId,
        matchId: currentMatchId,
        userId: awardedId,
        fishCount,
        inventoryRemaining: afterAward?.inventoryRemaining ?? 0
      })
    }

    /** 鱿鱼轮结时：局间倒计时推送延至结算弹窗 afterGameEnd+pacing 结束之后 */
    let nextHandPushDelayOverrideMs: number | undefined
    if (
      squidHandEffects?.roundEnded &&
      squidHandEffects.roundEndedSnapshot != null
    ) {
      const snap = squidHandEffects.roundEndedSnapshot
      const settlingNow = getRoomSquidRound(roomId)
      if (settlingNow?.phase === 'settling') {
        wsGateway.notifySquidRoundSettling(roomKey, {
          roomId,
          matchId: currentMatchId,
          squidRound: toWsSquidRoundSnapshot(settlingNow)
        })
      }
      const rows = snap.participantUserIds.map((uid) => {
        const paid = squidHandEffects.squidSettlePaid.get(uid) ?? 0
        const recv = squidHandEffects.squidSettleReceived.get(uid) ?? 0
        return {
          userId: uid,
          fishCount: Math.max(0, snap.fishByUserId[uid] ?? 0),
          squidSettlePaid: paid,
          squidSettleReceived: recv,
          squidNet: recv - paid
        }
      })
      const afterGameEndMs = gameRuntimeConfig.getNextHandCountdownPushDelayMs()
      const pacingMs = squidCfg.squidRoundEndPacingMs
      // 弹层节奏仅客户端计时；服务端用同口径推迟 next-hand 推送，勿在 drain 里 sleep。
      wsGateway.notifySquidRoundEnded(roomKey, {
        roomId,
        matchId: currentMatchId,
        roundIndex: snap.roundIndex,
        afterGameEndMs,
        pacingMs,
        rows
      })
      nextHandPushDelayOverrideMs = afterGameEndMs + pacingMs
      markSquidRoundIdleAfterSettle(roomId, snap)
    }

    texas.unlockSeats()
    // 游戏结束后, 轮换庄家位置
    // 在其他玩家加入时, 有新的BB anchor
    texas.rotateRolesForNewHand()

    const pendingLeaveCountBeforeFlush = getRuntime().pendingLeaveByUserId.size
    const roomMemberRows = await roomMember.findMany({
      where: { roomId },
      select: { userId: true }
    })
    const roomMemberUserIds = new Set(roomMemberRows.map((row) => row.userId))
    const { removedFromRingUserIds } =
      gameRuntimeRegistry.flushDeferredTexasSeatRemovals(
        roomKey,
        roomMemberUserIds
      )
    for (const userId of removedFromRingUserIds) {
      gameRuntimeRegistry.clearConnectionTracking(roomKey, userId)
    }
    const offlineGrace = await settleOfflineSeatGrace(ctx)
    if (offlineGrace.roomClosed) return
    const newlySeatedUserIds: number[] = []
    const blockWatcherAutoSeat = isSquidRoundBlockingWatcherSeat(roomId)
    if (!blockWatcherAutoSeat) {
      for (const watcher of texas.room.getPlayersBySeatStatus('hang')) {
        try {
          texas.room.seat(watcher)
          const uid = watcher.getUserInfo().id
          newlySeatedUserIds.push(uid)
          gameRuntimeRegistry.enqueuePendingPostBigBlind(roomKey, uid)
        } catch {
          // ignore: player may be removed concurrently
        }
      }
    }

    // 新一轮鱿鱼：下一手在发底牌后开轮（与首局相同），由 onDeal / start_game 发牌后 notify。

    const rosterDirty =
      removedFromRingUserIds.length > 0 ||
      pendingLeaveCountBeforeFlush > 0 ||
      offlineGrace.kickedUserIds.length > 0 ||
      newlySeatedUserIds.length > 0
    if (rosterDirty) {
      await wsGateway.notifyGameTableRosterFromRuntime(roomKey, roomId)
    }
    gameRuntimeRegistry.setQuitBlockedUntilBlindsPosted(roomKey, false)

    getRuntime().rollbackManager.clearInvalidatedFlag(currentMatchId)

    await roomModel.update({
      where: { id: roomId },
      data: { gameStatus: 'between_hands' }
    })
    maybeStartNextHandCountdown(
      roomId,
      nextHandPushDelayOverrideMs != null
        ? { pushDelayMs: nextHandPushDelayOverrideMs }
        : undefined
    )
  } catch (err) {
    logger.error('HandEnded handler failed', err)
    gameRuntimeRegistry.clearRunoutRunResults(roomKey)
  }
}

async function processTexasDomainEvent(
  ctx: TexasEventContext,
  e: TexasDomainEvent
): Promise<void> {
  const { texas, roomId, roomKey, roomInfo, wsGateway, getRuntime } = ctx

  await appendMatchDomainEventTapeFromCtx(ctx, e)

  switch (e.type) {
    case 'RolesAssigned': {
      gameRuntimeRegistry.clearRunoutHandsRevealed(roomKey)
      gameRuntimeRegistry.clearRunoutRunResults(roomKey)
      getRuntime().matchStartedAt = Date.now()
      const currentMatchId = getRuntime().currentMatchId
      if (currentMatchId == null) {
        logger.error('RolesAssigned skipped: currentMatchId is null')
        return
      }
      await match.update({
        where: { id: currentMatchId },
        data: { startedAt: new Date() }
      })
      const { players } = e.payload
      await prisma.$transaction(
        players.map((pl) => {
          const player = texas.dealer.getById(pl.userId)
          const balanceAtHandStart = Math.round(
            player?.balance ?? roomInfo.initialChips
          )
          return prisma.playerMatchRecord.upsert({
            where: {
              matchId_userId: {
                matchId: currentMatchId,
                userId: pl.userId
              }
            },
            create: {
              matchId: currentMatchId,
              userId: pl.userId,
              role: pl.role,
              handPokes: [],
              balanceAtHandStart
            },
            update: { role: pl.role, balanceAtHandStart }
          })
        })
      )
      wsGateway.notifyRolesAssigned(roomKey, {
        matchId: currentMatchId,
        roles: players.map((pl) => {
          const player = texas.dealer.getById(pl.userId)
          if (!player) {
            logger.error(
              `[RolesAssigned] player missing userId=${pl.userId} matchId=${currentMatchId}`
            )
          }
          const balance = player?.balance ?? roomInfo.initialChips
          return {
            userId: pl.userId,
            role: pl.role,
            actionIndex: pl.actionIndex,
            balance
          }
        })
      })
      return
    }
    case 'HoleCardsDealt': {
      const matchId = getRuntime().currentMatchId
      if (matchId == null) {
        logger.error('HoleCardsDealt skipped: currentMatchId is null')
        return
      }
      const entries = Object.entries(e.payload.byUserId)
      await prisma.$transaction(
        entries.map(([uid, handPokes]) =>
          prisma.playerMatchRecord.update({
            where: {
              matchId_userId: { matchId, userId: Number(uid) }
            },
            data: { handPokes }
          })
        )
      )
      for (const [uid, handPokes] of entries) {
        wsGateway.notifyHandDealtToUser(Number(uid), {
          matchId,
          roomId,
          handPokes
        })
      }
      return
    }
    case 'HandStarted': {
      const matchId = getRuntime().currentMatchId
      if (matchId == null) return
      await matchStageTimeRecord.create({
        data: { matchId, stage: 'pre_flop' }
      })
      wsGateway.notifyGameStart(roomKey, { matchId })
      return
    }
    case 'BlindsPosted': {
      gameRuntimeRegistry.setQuitBlockedUntilBlindsPosted(roomKey, false)
      const matchId = getRuntime().currentMatchId
      if (matchId != null) {
        await betRecord.createMany({
          data: e.payload.posts.map((post) => ({
            userId: post.userId,
            actionType: 'bet' as ActionType,
            amount: post.amount,
            stage: 'pre_flop',
            source: 'blind',
            matchId,
            domainHandId: e.payload.handId,
            domainEventSeq: e.payload.seq
          })),
          skipDuplicates: true
        })
        wsGateway.notifyGameBlindsPosted(roomKey, {
          matchId,
          roomId,
          posts: e.payload.posts.map((post) => ({
            ...post,
            balance: texas.dealer.getById(post.userId)?.balance ?? 0
          })),
          pool: texas.pool.totalAmount
        })
      }
      return
    }
    case 'PostedJoiningBigBlinds': {
      const matchId = getRuntime().currentMatchId
      if (matchId != null) {
        await betRecord.createMany({
          data: e.payload.posts.map((post) => ({
            userId: post.userId,
            actionType: 'bet' as ActionType,
            amount: post.amount,
            stage: 'pre_flop',
            source: 'blind',
            matchId,
            domainHandId: e.payload.handId,
            domainEventSeq: e.payload.seq
          })),
          skipDuplicates: true
        })
      }
      const posts = e.payload.posts.map((post) => {
        const pl = texas.dealer.getById(post.userId)
        return {
          userId: post.userId,
          amount: post.amount,
          requested: post.requested,
          balance: pl?.balance ?? 0,
          totalBetAmount: pl?.totalBetAmount ?? 0,
          currentStageBetAmount: pl?.currentStageTotalAmount ?? 0
        }
      })
      if (posts.length > 0) {
        wsGateway.notifyPlayersPostedBigBlind(roomKey, {
          roomId,
          matchId: getRuntime().currentMatchId,
          seatedUserIds: posts.map((p) => p.userId),
          posts,
          pool: texas.pool.totalAmount
        })
      }
      return
    }
    case 'PotUpdated':
    case 'TurnEnded':
    case 'PotAwarded':
      return
    case 'PlayerActed': {
      const matchId = getRuntime().currentMatchId
      if (matchId == null) return
      const amount = e.payload.amount ?? 0
      let row: { id: number }
      try {
        row = await betRecord.create({
          data: {
            userId: e.payload.userId,
            actionType: e.payload.actionType as ActionType,
            amount,
            stage: e.payload.street,
            source: 'action',
            matchId,
            domainHandId: e.payload.handId,
            domainEventSeq: e.payload.seq
          },
          select: { id: true }
        })
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          return
        }
        throw err
      }
      clearPlayerTurnTimeout(roomKey)
      const player = texas.dealer.find(
        (pl) => pl.getUserInfo().id === e.payload.userId
      )
      if (!player) {
        logger.error(`[PlayerActed] player missing userId=${e.payload.userId}`)
        return
      }
      wsGateway.notifyActionTaken(roomKey, {
        matchId,
        userId: e.payload.userId,
        actionId: row.id,
        actionType: e.payload.actionType,
        amount,
        pool: texas.pool.totalAmount,
        totalBetAmount: player.totalBetAmount,
        currentStageBetAmount: player.currentStageTotalAmount,
        balance: player.balance
      })
      return
    }
    case 'RunoutConsentRequired': {
      const matchId = getRuntime().currentMatchId
      if (matchId == null) return
      startRunoutConsentSession({
        roomKey,
        roomId,
        matchId,
        stillInUserIds: e.payload.stillInUserIds,
        notifyOffer: (data) =>
          wsGateway.notifyRunoutConsentOffer(roomKey, data),
        notifyVote: (data) => wsGateway.notifyRunoutConsentVote(roomKey, data)
      })
      return
    }
    case 'RunoutHandsRevealed': {
      const matchId = getRuntime().currentMatchId
      if (matchId == null) return
      const payload = {
        matchId,
        revealedHands: e.payload.revealedHands,
        runCount: e.payload.runCount ?? 1
      }
      gameRuntimeRegistry.setRunoutHandsRevealed(roomKey, payload)
      wsGateway.notifyRunoutHandsRevealed(roomKey, payload)
      return
    }
    case 'StageAdvanced': {
      const matchId = getRuntime().currentMatchId
      if (matchId == null) return
      // `update` 按 matchId_stage 在记录不存在时会抛 Prisma P2025（Record not found）。
      // 跑马路多段亮牌时，后续 fromStage 可能从未 insert（未为纯亮牌街建表），故用 updateMany：无行则 0 更新、不抛错。
      // boardReset（第二跑起点）不写街时间。
      if (!e.payload.boardReset) {
        await matchStageTimeRecord.updateMany({
          where: {
            matchId,
            stage: e.payload.fromStage,
            endAt: null
          },
          data: { endAt: new Date() }
        })
      }
      // 跑马路仅亮公牌：关闭 fromStage 即可，不为 toStage 建新行
      if (e.payload.advanceKind !== 'runout_reveal' && !e.payload.boardReset) {
        await matchStageTimeRecord.create({
          data: { matchId, stage: e.payload.toStage }
        })
      }

      // 第一跑河牌已在上一事件下发；boardReset 前：推收池名单 + 两跑间隔，再重置公牌
      if (e.payload.boardReset) {
        await notifyRunoutBoardWinners(ctx, matchId, 1)
        await sleep(gameRuntimeConfig.getRunoutInterRunDelayMs())
      }

      wsGateway.notifyStageChanged(roomKey, {
        matchId,
        stage: e.payload.toStage,
        advanceKind: e.payload.advanceKind,
        pokesToReveal: e.payload.pokesRevealedThisStep,
        ...(e.payload.runIndex != null ? { runIndex: e.payload.runIndex } : {}),
        ...(e.payload.boardReset ? { boardReset: true } : {})
      })

      // 第二跑河牌亮完：与单次「stage → game-end」同用进街间隔，再推本跑收池名单（随后 HandEnded）
      if (
        e.payload.advanceKind === 'runout_reveal' &&
        !e.payload.boardReset &&
        e.payload.runIndex === 2 &&
        e.payload.toStage === 'river'
      ) {
        await sleep(gameRuntimeConfig.getGameWsStageChangedDelayMs())
        await notifyRunoutBoardWinners(ctx, matchId, 2)
      }
      return
    }
    case 'TurnOffered': {
      const matchId = getRuntime().currentMatchId
      if (matchId == null) return
      if (gameRuntimeRegistry.hasQueuedLeave(roomKey, e.payload.userId)) {
        try {
          const autoFoldEvents = texas.dispatchCommand({
            type: 'FoldDueToLeave',
            playerId: e.payload.userId
          })
          await interpretTexasDomainEvents(ctx, autoFoldEvents)
          return
        } catch (err) {
          logger.error(
            `[TurnOffered] auto FoldDueToLeave failed userId=${e.payload.userId} roomId=${roomId}`,
            err
          )
          throw err
        }
      }
      const serverNow = Date.now()
      /**
       * 离线托管：轮到离线玩家时不再使用房间常规思考时长，统一短计时 5s。
       * 到期后仍走既有 timeout 分支（CheckDueToTimeout/FoldDueToTimeout）。
       */
      const thinkingTimeMs = gameRuntimeRegistry.isUserOffline(
        roomKey,
        e.payload.userId
      )
        ? OFFLINE_TURN_THINKING_TIME_MS
        : roomInfo.thinkingTime * 1000
      const deadlineAt = serverNow + thinkingTimeMs
      schedulePlayerTurnTimeout({
        roomKey,
        userId: e.payload.userId,
        deadlineAt,
        handId: e.payload.handId
      })
      wsGateway.notifyActionRequired(roomKey, {
        matchId,
        userId: e.payload.userId,
        deadlineAt,
        allowedActions: e.payload.allowedActions,
        restrict: e.payload.restrict,
        serverNow
      })
      const { scheduleYourTurnPush } = await import(
        '../../../../services/pushNotifications'
      )
      scheduleYourTurnPush({
        userId: e.payload.userId,
        roomId,
        matchId
      })
      return
    }
    case 'HandEnded':
      await handleHandEnded(ctx, e)
      return
    default: {
      const _exhaustive: never = e
      void _exhaustive
    }
  }
}

export async function drainBufferedDomainEvents(
  ctx: TexasEventContext
): Promise<void> {
  for (;;) {
    const batch = ctx.texas.drainDomainEvents()
    if (batch.length === 0) break
    for (const ev of batch) {
      await processTexasDomainEvent(ctx, ev)
    }
  }
}

setRunoutConsentFinalizer(async ({ roomKey, runCount, matchId, votes }) => {
  const ctx = getTexasEventContextForRoom(roomKey)
  ctx.wsGateway.notifyRunoutConsentResolved(roomKey, {
    matchId,
    runCount,
    votes
  })
  const texas = gameRuntimeRegistry.getTexas(roomKey)
  if (!texas) return
  await withRoomEventDrainLock(roomKey, async () => {
    const events = texas.resolveRunoutConsent(runCount)
    await interpretTexasDomainEvents(ctx, events)
    await drainBufferedDomainEvents(ctx)
    await drainPendingFlowQueueWithPacing(ctx)
  })
})

/**
 * Core 固定使用 `pendingFlowOps`：行动结束后先等 `actionRequired` 间隔，再按队列消费进街/交权；
 * 连续进街之间再等 `stageChanged` 间隔。
 */
export async function drainPendingFlowQueueWithPacing(
  ctx: TexasEventContext
): Promise<void> {
  const texas = ctx.texas
  if (texas.getPendingFlowOps().length === 0) return

  const afterActionMs = gameRuntimeConfig.getGameWsActionRequiredDelayMs()
  const betweenStagesMs = gameRuntimeConfig.getGameWsStageChangedDelayMs()

  await sleep(afterActionMs)

  while (texas.getPendingFlowOps().length > 0) {
    const [head] = texas.getPendingFlowOps()
    if (head?.kind === 'stage_advance') {
      const stepEvents = texas.applyPendingStageAdvance()
      await interpretTexasDomainEvents(ctx, stepEvents)
      await drainBufferedDomainEvents(ctx)
      if (texas.getPendingFlowOps().length > 0) {
        await sleep(betweenStagesMs)
      }
    } else {
      const stepEvents = texas.flushPendingTurnHandoff()
      await interpretTexasDomainEvents(ctx, stepEvents)
      await drainBufferedDomainEvents(ctx)
    }
  }
}

function scheduleDeferredPendingFlowPacing(ctx: TexasEventContext): void {
  void withRoomEventDrainLock(ctx.roomKey, async () => {
    try {
      await drainPendingFlowQueueWithPacing(ctx)
    } catch (e: unknown) {
      if (e instanceof TexasError && isFatalTexasErrorCode(e.code)) {
        await handleFatalTexasEngineError({
          error: e,
          roomId: ctx.roomId,
          roomKey: ctx.roomKey,
          getRuntime: ctx.getRuntime
        })
      } else {
        logger.error('[texas domain] deferred pacing failed', e)
      }
    }
  })
}

export type DrainAndInterpretOptions = {
  /** Core 同步返回的一批事件（已 drain，须先解释再消费队列） */
  preEvents?: readonly TexasDomainEvent[]
  /**
   * 为 true 时：只 await `preEvents` 解释与 `drainBufferedDomainEvents`；
   * `pendingFlowOps` 节拍队列在后台继续跑，不阻塞 HTTP 响应。
   */
  deferPacing?: boolean
}

/**
 * 解释领域事件并按运行时配置节拍消费 `pendingFlowOps`。
 * 与 texas-poker-core 同步返回 API 对齐：`dispatchCommand` / `applyPendingStageAdvance` 等返回值经 `preEvents` 传入。
 */
export async function drainAndInterpretTexas(
  ctx: TexasEventContext,
  options?: DrainAndInterpretOptions
): Promise<void> {
  await withRoomEventDrainLock(ctx.roomKey, async () => {
    if (options?.preEvents?.length) {
      await interpretTexasDomainEvents(ctx, options.preEvents)
    }
    await drainBufferedDomainEvents(ctx)
    if (options?.deferPacing) {
      scheduleDeferredPendingFlowPacing(ctx)
      return
    }
    await drainPendingFlowQueueWithPacing(ctx)
  })
}
