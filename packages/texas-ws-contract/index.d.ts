import type {
  ActionType,
  Poke,
  RankCategory,
  RankSignature,
  RoleEnum,
  StageEnum
} from 'texas-poker-core'

export type WsPlayerRolesAssignedData = {
  matchId: number
  roles: Array<{
    userId: number
    role: RoleEnum
    actionIndex: number
    /** 本手开局、贴盲注前的桌上可下注余额（引擎真值；续局时未必等于房间 initialChips） */
    balance: number
  }>
}

export type WsPlayerHandDealtData = {
  matchId: number
  roomId: number
  handPokes: Poke[]
}

export type WsGameStartData = {
  matchId: number
}

export type WsGameBlindsPostedData = {
  matchId: number
  roomId: number
  posts: Array<{ userId: number; amount: number; kind: 'sb' | 'bb'; balance: number }>
  pool: number
}

export type WsPlayerActionRequiredData = {
  matchId: number
  userId: number
  serverNow: number
  deadlineAt: number
  allowedActions: ActionType[]
  restrict?: {
    min: number
    max: number
  }
}

export type WsPlayerActionTakenData = {
  matchId: number
  userId: number
  actionId: number
  actionType: ActionType
  amount: number
  pool: number
  totalBetAmount: number
  currentStageBetAmount: number
  balance: number
}

export type WsGameStageChangedData = {
  matchId: number
  stage: StageEnum
  /** 进街原因：正常下注轮结束 / 跑马路亮牌。 */
  advanceKind: 'betting_round_complete' | 'runout_reveal'
  pokesToReveal: Poke[]
  /** 二次跑马第几跑；缺省视为 1 */
  runIndex?: 1 | 2
  /**
   * 第二跑开始：客户端应将本跑将揭示的公牌位先置 hidden。
   * 此时 `pokesToReveal` 通常为空，`stage` 回到协商时的阶段。
   */
  boardReset?: boolean
}

/** 跑马协商单票；进度广播与 hydrate 共用。 */
export type WsRunoutConsentVoteEntry = {
  userId: number
  agree: boolean
}

/** 跑马协商：询问仍在场玩家是否同意两次跑马（含跟注未全押）。 */
export type WsRunoutConsentOfferData = {
  matchId: number
  stillInUserIds: number[]
  deadlineAt: number
  timeoutMs: number
  serverNow: number
  /** 已投票者；开局为空，快照 hydrate 带回当前进度 */
  votes?: WsRunoutConsentVoteEntry[]
}

/**
 * 跑马协商投票进度（每次有人回复后广播）。
 * 客户端用 `votes` 更新头像条；未投者不在数组中。
 */
export type WsRunoutConsentVoteData = {
  matchId: number
  stillInUserIds: number[]
  votes: WsRunoutConsentVoteEntry[]
  agreedCount: number
  pendingCount: number
  serverNow: number
  deadlineAt: number
}

export type WsRunoutConsentResolvedData = {
  matchId: number
  runCount: 1 | 2
  votes: Array<{ userId: number; agree: boolean }>
}

/** 二次跑马：某跑仍在摊牌的各座牌力（与 `runout-run-result.seats` / `runs[].seats` 同形）。 */
export type WsRunoutRunSeatRank = {
  userId: number
  rankCategory?: RankCategory
  rankSignature?: RankSignature
}

/** 二次跑马：某一跑结束时的收池赢家 + 该跑最大牌型（按该跑公牌比牌；平分时多人）。 */
export type WsRunoutRunResultData = {
  matchId: number
  runIndex: 1 | 2
  /** 本跑桌上最大牌型类别；比牌失败时可缺省 */
  bestRankCategory?: RankCategory
  /** 本跑桌上最大牌力签名；客户端公牌上方条与左侧两跑面板共用 */
  bestRankSignature?: RankSignature
  /**
   * 本跑桌上最大五张组合（并列赢家各一组）；客户端公牌/手牌高亮 dim 用。
   * 与 `game-end.runs[].bestPokes` 同语义。
   */
  bestPokes?: Array<Poke[]>
  /**
   * 仍在摊牌中的各座本跑牌力；客户端手牌底「牌型」标签。
   * 缺省时客户端仅能给赢家贴 `bestRankCategory`。
   */
  seats?: WsRunoutRunSeatRank[]
  winners: Array<{
    userId: number
    name: string
    avatarUrl: string | null
    avatarKey: string
  }>
}

/** HTTP 快照：二次跑马进行中的进度（重连 / 中途入桌 hydrate）。 */
export type WsRunoutProgressData = {
  matchId: number
  runCount: 2
  runIndex: 1 | 2
  /** 已完成的各跑结果（按 runIndex 升序） */
  results: WsRunoutRunResultData[]
}

/** 进入跑马路时对仍在摊牌中的玩家同步亮底牌（每手至多一次；不受进街 pacing 影响）。 */
export type WsRunoutHandsRevealedData = {
  matchId: number
  revealedHands: Array<{
    userId: number
    handPokes: Poke[]
  }>
  runCount?: 1 | 2
}

export type WsMatchOverviewWagerItem = {
  userId: number
  totalWager: number
  /** 本房参与手数（中途入座者少于全桌手数） */
  matchCount: number
  /** 本房累计总下注 / 参与手数；无手数时为 0 */
  avgBetAmount: number
  chipTopUpCount: number
  chipTopUpAmount: number
  /** 本房鱿鱼轮结累计：收到 − 付出；无鱿鱼局时为 0 */
  totalSquidNet?: number
}

export type WsMatchOverviewBillItem = {
  fromUserId: number
  toUserId: number
  amount: number
}

export type WsMatchOverview = {
  billList: WsMatchOverviewBillItem[]
  /** 按 `totalWager` 降序：净赢在上、净输在下；同额顺序由服务端稳定排序。 */
  wagerList: WsMatchOverviewWagerItem[]
  playerProfiles: WsPlayerProfileItem[]
}

/**
 * 本房累计输赢曲线（方案 C）：
 * - X = 本房已结束对局顺序 `handIndex` 1..N（全员共用）
 * - Y = 累计 `∑wager`；未参与的局沿用上一手有效值；尚未入座前为 `null`
 */
export type WsMatchWagerCurveSeriesItem = {
  userId: number
  /** 与 `handCount` 等长；`null` = 该手前尚未入座 */
  cumulatives: Array<number | null>
  /** 与 `handCount` 等长；该手是否有 PlayerMatchRecord */
  participated: boolean[]
}

export type WsMatchWagerCurve = {
  roomId: number
  handCount: number
  matchIds: number[]
  series: WsMatchWagerCurveSeriesItem[]
  playerProfiles: WsPlayerProfileItem[]
}

export type WsPlayerProfileItem = {
  userId: number
  name: string
  avatarUrl: string | null
  avatarKey: string
  /** 与 `User.pokerBackgroundKey`、结算 `game-end.settleList` 同源 */
  pokerBackgroundKey: string
}

/**
 * 二次跑马时每跑净输赢；与整手 `wager` 之和一致（不含 27o）。
 * 局间结算 UI 以 `wager` 为主；本字段可选，客户端默认可不展示。
 */
export type WsGameEndRunWagers = [number, number]

export type WsGameEndSettleItem = {
  userId: number
  name: string
  avatarUrl: string | null
  avatarKey: string
  pokerBackgroundKey: string | null
  balance: number
  /** 整手净输赢（含 27o）；二次跑马结算席位应优先展示本字段 */
  wager: number
  /** 二次跑马：每跑净输赢；缺省表示非二次。结算默认可不渲染 */
  runWagers?: WsGameEndRunWagers
  sevenTwoBonusPaid: number
  sevenTwoBonusReceived: number
  /** 血战鱿鱼轮结分摊（仅鱿鱼房；未开启鱿鱼的局省略） */
  squidSettlePaid?: number
  squidSettleReceived?: number
  isAllIn: boolean
  isFold: boolean
  canVoluntaryShowHand: boolean
  handPokes: Poke[]
  rankCategory?: RankCategory
  rankStrength?: number
  /** 与 handPokes 一致：看他人且（对方弃牌 或 未摊牌）时不出现 */
  rankSignature?: RankSignature
}

/** 二次跑马每跑展示快照；牌力 SSOT。边池下 `winnerUserIds` ≠ 实际分筹金额。 */
export type WsGameEndRunItem = {
  runIndex: 1 | 2
  boardPokes: Poke[]
  bestPokes?: Array<Poke[]>
  bestRankCategory?: RankCategory
  bestRankSignature?: RankSignature
  bestRankStrength?: number
  winnerUserIds?: number[]
  /**
   * 仍在摊牌的各座本跑牌力；战绩详情 / 回放 / 终局 `runs[]` 席位标签权威。
   * 旧局可能缺省，客户端可回退本地按 board+手牌重算。
   */
  seats?: WsRunoutRunSeatRank[]
}

/**
 * `game-end` / 局间 `lastGameEnd`。
 *
 * **二次跑马（`runCount === 2`）消费约定：**
 * - **勿**把顶层 `bestRankSignature` / `bestRankCategory` / `bestPokes` 当「整手最大牌」
 *   （服务端可省略；仅对应其中一跑，易误导）。
 * - 每跑牌型 / 公牌 / 牌力收池人：看 `runs[]`（中途另有 `runout-run-result`）。
 * - 各座本跑牌型标签：看 `runs[].seats`（落库 `Match.settlementRuns[].seats`）。
 * - 结算席位金额：展示 `settleList[].wager`；皇冠/高亮用净赢（如 `wager > 0`），勿用顶层签名。
 */
export type WsGameEndData = {
  matchId: number
  settleList: WsGameEndSettleItem[]
  matchOverview: WsMatchOverview
  boardThroughStage: StageEnum
  /**
   * 单次跑马：桌上最大牌型。二次跑马时服务端应省略（见 `runs[]`）。
   */
  bestRankCategory?: RankCategory
  /**
   * 单次跑马：与 `bestPokes[0]` 对应的牌力签名；独赢弃牌可无。
   * 二次跑马时服务端应省略，客户端勿当整手最大牌。
   */
  bestRankSignature?: RankSignature
  gameDuration: number
  /**
   * 单次跑马：桌上最大五张组合。二次跑马时应为空数组，见 `runs[].bestPokes`。
   */
  bestPokes: Array<Poke[]>
  totalBetAmount: number
  /** 跑马次数；缺省视为 1 */
  runCount?: 1 | 2
  /** 二次跑马每跑快照；`runCount === 2` 时为牌力展示权威 */
  runs?: WsGameEndRunItem[]
}

export type WsGameEnteringData = {
  roomId: number
}

export type WsGameEnteringProgressData = {
  roomId: number
  expectedUserIds: number[]
  connectedUserIds: number[]
}

export type WsGameEnteredData = {
  roomId: number
  matchId: number
  userIds: number[]
}

export type WsGameEnteringResolvedData = {
  roomId: number
  outcome: 'back_waiting_room' | 'destroy_room'
  connectedUserIds: number[]
  kickedUserIds: number[]
  ownerId: number | null
}

/** 引擎致命错误：本手 DB 已删；客户端应提示并回首页，勿再按本事件恢复桌上状态。人数不足关房见 `game-room-closed`。 */
export type WsGameInvalidatedData = {
  roomId: number
  matchId: number
  reason: string
  source: 'engine_error'
}

export type WsNextHandCountdownStartedData = {
  roomId: number
  endsAt: number
  lockAt: number
  serverNow: number
}

export type WsNextHandCountdownCancelledData = {
  roomId: number
}

export type WsPlayerChipTopUpData = {
  roomId: number
  userId: number
  afterMatchId: number
  topUpAmount: number
  balanceAfter: number
}

export type WsPlayerBuiltInVoiceData = {
  userId: number
  voiceName: string
}

export type WsOnlineStatus = 'online' | 'offline'

export type WsPlayerQuitGameData = {
  roomId: number
  userId: number
  /**
   * 单播给 `userId` 本人：用于被踢/补码失败等退场提示。
   * 他人以 `game-table-roster` 为准同步牌桌名单。
   */
  reason?: 'quit' | 'zero_balance_no_topup' | 'offline_grace'
}

/** 对局内玩家连接状态变化（仅用于展示/倒计时策略，不代表离桌）。 */
export type WsPlayerStatusChangeData = {
  roomId: number
  userId: number
  status: WsOnlineStatus
}

/** 玩家已提交退出（用于客户端提示，不代表已从牌桌摘除）。 */
export type WsPlayerLeftGameData = {
  roomId: number
  userId: number
  name: string
  avatarKey: string
}

export type WsGameRoomClosedData = {
  roomId: number
  reason: 'insufficient_players'
}

export type WsPlayersPostedBigBlindData = {
  roomId: number
  matchId: number | null
  /** 与 `posts[].userId` 一致；服务端据此 `resyncGameRoomSeatPresence`。 */
  seatedUserIds: number[]
  /** 与 Core `PostedJoiningBigBlinds.payload.posts` 对齐的一次性批量（含单元素 `PostBigBlind`）。 */
  posts: Array<{
    userId: number
    amount: number
    /** 桌级大盲规定额；短码时 `amount` 可能更小。 */
    requested: number
    balance: number
    totalBetAmount: number
    currentStageBetAmount: number
  }>
  pool: number
}

/** 在座行：含本手「已提交离场、环上尚未摘除」的 `leavePending`（与 HTTP `fetchCurrentGameState.seats` 可对齐）。 */
export type WsGameTableRosterSeat = WsPlayerProfileItem & {
  leavePending?: boolean
  onlineStatus?: WsOnlineStatus
  /** 血战鱿鱼：当前轮持鱼条数（仅活跃轮内参与者） */
  squidFishCount?: number
}

/** 观战行：仅 profile + 连接态，不含 `leavePending` 语义。 */
export type WsGameTableRosterWatcher = WsPlayerProfileItem & {
  onlineStatus?: WsOnlineStatus
}

/**
 * 全房牌桌名单快照：当前 on-set（`seats`）与 hang（`watchers`）的展示权威。
 * 与 `player-left-game` 配合：全房名单以本事件为准；`player-quit-game` 仅单播离场本人（见该类型注释）。
 */
export type WsGameTableRosterData = {
  roomId: number
  /** 单调递增，便于客户端检测丢序并触发 `fetchCurrentGameState` 纠偏。 */
  rosterSeq: number
  seats: WsGameTableRosterSeat[]
  watchers: WsGameTableRosterWatcher[]
}

export type WsPlayerHandVoluntarilyShownData = {
  roomId: number
  matchId: number
  userId: number
  handPokes: Poke[]
  rankCategory: RankCategory | null
}

export type WsSquidRoundSnapshot = {
  phase: 'idle' | 'active' | 'settling'
  roundIndex: number
  totalInventory: number
  inventoryRemaining: number
  participantUserIds: number[]
  fishByUserId: Record<number, number>
}

export type WsSquidRoundStartedData = {
  roomId: number
  matchId: number
  roundIndex: number
  totalInventory: number
  participantUserIds: number[]
  /** 发牌后延迟再展示开局说明弹层（客户端计时；默认见 squidRoundStartAfterDealMs） */
  afterDealMs?: number
  /**
   * 说明弹层展示后的停留时长（客户端计时）。
   * 首轮默认见 `squidRoundStartPacingMs`；轮间（roundIndex>1）见
   * `squidRoundStartInterRoundPacingMs`。`showIntro=false` 时为 0。
   * 服务端会在发牌后对齐 afterDeal+pacing 再 start；客户端到时自动关，
   * 亦可在首位 `player-action-required` 时提前关。
   */
  pacingMs?: number
  /**
   * 是否展示开局说明弹层。轮间可由 App 客户端开关关闭；关闭时仍开轮，
   * 但 afterDeal/pacing/hold 为 0。缺省视为 true（旧服务端）。
   */
  showIntro?: boolean
  /** 单鱼基础罚金（大盲倍数），弹层展示用 */
  penaltyBb: number
}

export type WsSquidRoundEndedData = {
  roomId: number
  matchId: number
  roundIndex: number
  /**
   * game-end 后延迟再展示结算弹层（客户端计时）。
   * 通常与运行时 `nextHandCountdownPushDelayMs` 同值；服务端会再延 `pacingMs`
   * 后才推 `next-hand-countdown-started`，避免倒计时与结算弹窗重叠。
   */
  afterGameEndMs?: number
  /** 结算弹层展示时长；结束后才开始下一手局间倒计时 */
  pacingMs: number
  rows: Array<{
    userId: number
    fishCount: number
    squidSettlePaid: number
    squidSettleReceived: number
    squidNet: number
  }>
}

export type WsSquidFishAwardedData = {
  roomId: number
  matchId: number
  userId: number
  fishCount: number
  inventoryRemaining: number
}

/** 本轮结束条件已满足，桌上筹码结算中；`squidRound.phase === 'settling'` */
export type WsSquidRoundSettlingData = {
  roomId: number
  matchId: number
  squidRound: WsSquidRoundSnapshot
}

export type WsGameRoomReplayItem = {
  seq: number
  payload: Record<string, unknown>
}

export type WsGameRoomReplayData = {
  roomId: number
  afterSeq: number
  throughSeq: number
  latestSeq: number
  /** 服务端当前 replay 世代；进程重启会变化。 */
  replayEpoch: string
  events: WsGameRoomReplayItem[]
  truncated?: boolean
}

export type WsEventDataMap = {
  'game-entering': WsGameEnteringData
  'game-entering-progress': WsGameEnteringProgressData
  'game-entered': WsGameEnteredData
  'game-entering-resolved': WsGameEnteringResolvedData
  'game-invalidated': WsGameInvalidatedData
  'next-hand-countdown-started': WsNextHandCountdownStartedData
  'next-hand-countdown-cancelled': WsNextHandCountdownCancelledData
  'player-roles-assigned': WsPlayerRolesAssignedData
  'player-hand-dealt': WsPlayerHandDealtData
  'game-start': WsGameStartData
  'game-blinds-posted': WsGameBlindsPostedData
  'player-action-required': WsPlayerActionRequiredData
  'player-action-taken': WsPlayerActionTakenData
  'game-stage-changed': WsGameStageChangedData
  'runout-consent-offer': WsRunoutConsentOfferData
  'runout-consent-vote': WsRunoutConsentVoteData
  'runout-consent-resolved': WsRunoutConsentResolvedData
  'runout-run-result': WsRunoutRunResultData
  'runout-hands-revealed': WsRunoutHandsRevealedData
  'game-end': WsGameEndData
  'player-chip-top-up': WsPlayerChipTopUpData
  'player-built-in-voice': WsPlayerBuiltInVoiceData
  'player-status-change': WsPlayerStatusChangeData
  'player-left-game': WsPlayerLeftGameData
  'player-quit-game': WsPlayerQuitGameData
  'game-room-closed': WsGameRoomClosedData
  'players-posted-big-blind': WsPlayersPostedBigBlindData
  'game-table-roster': WsGameTableRosterData
  'player-hand-voluntarily-shown': WsPlayerHandVoluntarilyShownData
  'squid-round-started': WsSquidRoundStartedData
  'squid-round-settling': WsSquidRoundSettlingData
  'squid-round-ended': WsSquidRoundEndedData
  'squid-fish-awarded': WsSquidFishAwardedData
  'game-room-replay': WsGameRoomReplayData
}

export type WsEventType = keyof WsEventDataMap

export type WsMessage<T extends WsEventType = WsEventType> = {
  type: T
  data: WsEventDataMap[T]
  /**
   * `/game` 全房广播序号（仅 replayable 事件携带）：
   * - 同一 `replayEpoch` 内单调递增；
   * - 可用于客户端幂等去重（忽略 `seq <= lastHandledSeq`）；
   * - room-list / waiting-room 事件通常不带该字段。
   */
  seq?: number
  /**
   * `/game` replay 世代标识（进程重启后变化），用于和 `seq` 组合判断序列是否可比较。
   */
  replayEpoch?: string
}

/**
 * room-list / waiting-room 命名空间事件（不属于 /game 流）。
 */
export type WsWaitingRoomMemberJoinedData = {
  userId: number
  name: string
  avatarUrl: string | null
  avatarKey: string
  pokerBackgroundKey: string
  tableBackgroundKey: string
  joinedAt: string
  isOwner: boolean
}

export type WsWaitingRoomMemberLeftData = {
  userId: number
  reason: 'quit' | 'kick'
  operatorId?: number
}

export type WsWaitingRoomMemberPresenceData = {
  userId: number
  /** presence 语义态，便于客户端做三态处理。 */
  state: 'online' | 'offline' | 'pending'
  /** 房间内 presence 事件序号（单调递增）。 */
  seq?: number
}

export type WsWaitingRoomPresenceSnapshotData = {
  roomId: number
  /** 快照对应的最新 presence 事件序号。 */
  seq: number
  members: Array<{
    userId: number
    state: 'online' | 'offline' | 'pending'
  }>
}

export type WsWaitingRoomOwnerChangedData = {
  oldOwnerId: number
  newOwnerId: number
}

export type WsRoomListMemberCountChangedData = {
  roomId: number
  memberCount: number
}

export type WsRoomListPlaySession = 'lobby' | 'in_game'

export type WsRoomListPlaySessionChangedData = {
  roomId: number
  playSession: WsRoomListPlaySession
}

export type WsRoomListRoomDeletedData = {
  roomId: number
}

export type WsRoomListRoomCreatedData = {
  id: number
  code: string
  owner: {
    id: number
    name: string
    avatarUrl: string | null
    avatarKey: string
    pokerBackgroundKey: string
    tableBackgroundKey: string
  }
  initialChips: number
  thinkingTime: number
  lowestBetAmount: number
  tableType: 'quick' | 'standard' | 'deep' | 'custom'
  sevenTwoBonusEnabled: boolean
  squidGameEnabled?: boolean
  createdAt: string
  memberCount: number
  playSession: WsRoomListPlaySession
}

export type RoomWsEventDataMap = {
  'waiting-room-member-joined': WsWaitingRoomMemberJoinedData
  'waiting-room-member-left': WsWaitingRoomMemberLeftData
  'waiting-room-member-presence': WsWaitingRoomMemberPresenceData
  'waiting-room-presence-snapshot': WsWaitingRoomPresenceSnapshotData
  'waiting-room-owner-changed': WsWaitingRoomOwnerChangedData
  'room-list-member-count-changed': WsRoomListMemberCountChangedData
  'room-list-play-session-changed': WsRoomListPlaySessionChangedData
  'room-list-room-deleted': WsRoomListRoomDeletedData
  'room-list-room-created': WsRoomListRoomCreatedData
}

export type RoomWsEventType = keyof RoomWsEventDataMap

export type RoomWsMessage<T extends RoomWsEventType = RoomWsEventType> = {
  type: T
  data: RoomWsEventDataMap[T]
}

export type PostGameTakeActionParams = {
  actionType: ActionType
  amount?: number
}

export type PostGameShowMyHandPokesParams = {
  roomId: number
  matchId: number
}

export type PostGameRunoutConsentReplyParams = {
  roomId: number
  matchId: number
  agree: boolean
}

export type PostGameSendBuiltInVoiceParams = {
  roomId: number
  voiceName: string
}
