/**
 * 管理端「运行时设置」展示用：字段说明与分组（与 `GameRuntimeConfigPatch` 对齐）。
 */
export type RuntimeConfigFieldGroup = 'websocket' | 'nextHand' | 'firstHand'

export type RuntimeConfigFieldDef = {
  /** 与 `GameRuntimeConfigPatch` 键一致 */
  key:
    | 'actionRequiredWsDelayMs'
    | 'stageChangedWsDelayMs'
    | 'runoutInterRunDelayMs'
    | 'runoutToGameEndDelayMs'
    | 'runoutConsentTimeoutMs'
    | 'runoutConsentVetoPacingMs'
    | 'startGameBeforeAssignRolesDelayMs'
    | 'nextHandCountdownPushDelayMs'
    | 'nextHandLockAtOffsetMs'
    | 'nextHandLockedTailBeforeEndsMs'
    | 'nextHandDealAfterEndMs'
    | 'nextHandStartAfterDealMs'
  label: string
  group: RuntimeConfigFieldGroup
  /** 面向运维的详细说明（多句） */
  description: string
  minMs: number
  maxMs: number
}

export const runtimeConfigFieldDefinitions: RuntimeConfigFieldDef[] = [
  {
    key: 'actionRequiredWsDelayMs',
    label: '行动后 WS 间隔',
    group: 'websocket',
    minMs: 0,
    maxMs: 120_000,
    description:
      '某位玩家完成行动（跟注、弃牌等）之后，到引擎向客户端推送下一条「需要行动」或相关 WS 消息之间的最短等待。用于给客户端动画、筹码飞入留出时间；过小会显得卡顿或消息「抢跑」，过大则牌局拖沓。单位：毫秒。'
  },
  {
    key: 'stageChangedWsDelayMs',
    label: '进街 / 阶段 WS 间隔',
    group: 'websocket',
    minMs: 0,
    maxMs: 120_000,
    description:
      '引擎在「待处理操作队列」里连续推进多条 WS 时，相邻两条之间的间隔（例如翻公牌、切换街道）。单次摊牌后推送 `game-end` 前、以及二次跑马第二跑河牌 `game-stage-changed` 到 `runout-run-result` 之间亦复用该值；二次跑马 `runout-run-result` 到 `game-end` 见「二次跑马终局间隔」。不推迟 `game-stage-changed` 本身。单位：毫秒。'
  },
  {
    key: 'runoutInterRunDelayMs',
    label: '二次跑马两跑间隔',
    group: 'websocket',
    minMs: 0,
    maxMs: 120_000,
    description:
      '协商二次跑马时：第一跑河牌揭示之后、第二跑公牌重置（boardReset）之前的额外停顿，便于看清第一跑结果。默认 5000ms；与进街间隔独立。单位：毫秒。'
  },
  {
    key: 'runoutToGameEndDelayMs',
    label: '二次跑马终局间隔',
    group: 'websocket',
    minMs: 0,
    maxMs: 120_000,
    description:
      '二次跑马第二跑 `runout-run-result` 之后、本手 `game-end` 之前的短停顿（牌力已在本跑结果展示，此处主要为切入 wager 结算留过渡）。默认 400ms；河牌 `game-stage-changed` → 本跑结果见「进街 / 阶段 WS 间隔」。单位：毫秒。'
  },
  {
    key: 'runoutConsentTimeoutMs',
    label: '跑马协商投票倒计时',
    group: 'websocket',
    minMs: 0,
    maxMs: 120_000,
    description:
      '摊牌后二次跑马协商：仍在局玩家的投票窗口。超时未全员同意则按否决处理（单次跑马）。默认 10000ms。单位：毫秒。'
  },
  {
    key: 'runoutConsentVetoPacingMs',
    label: '跑马协商结束窗 pacing',
    group: 'websocket',
    minMs: 0,
    maxMs: 120_000,
    description:
      '全员同意、否决或投票窗口超时后，先锁票并等待此时长再关弹窗、开跑马（避免弹窗关与翻牌叠帧；否决可见否决者）。默认 1600ms；为 0 则立即结算。单位：毫秒。'
  },
  {
    key: 'startGameBeforeAssignRolesDelayMs',
    label: '首局分配角色前延迟',
    group: 'firstHand',
    minMs: 0,
    maxMs: 120_000,
    description:
      '首局所有人进桌、房主触发开始后，到服务端真正分配座位与角色之前的延迟。用于等待进桌过渡 UI、避免刚进桌就立刻弹行动条。单位：毫秒。'
  },
  {
    key: 'nextHandCountdownPushDelayMs',
    label: '局间倒计时推送延迟',
    group: 'nextHand',
    minMs: 0,
    maxMs: 120_000,
    description:
      '上一手 `game-end` 之后，再等待多久才广播 `next-hand-countdown-started`（无鱿鱼轮结时）。鱿鱼轮结时同一值经 `squid-round-ended.afterGameEndMs` 下发用于延迟弹出结算窗；局间倒计时则再延后 `squidRoundEndPacingMs`，等结算弹窗结束后才推送。单位：毫秒。'
  },
  {
    key: 'nextHandLockAtOffsetMs',
    label: '锁座时刻（相对倒计时起点）',
    group: 'nextHand',
    minMs: 0,
    maxMs: 120_000,
    description:
      '从 `next-hand-countdown-started` 报文中的 `serverNow` 起算，经过多少毫秒到达「锁座」时刻：此后不可再退出本局。须不晚于「分配角色」时刻；与下一项「锁座后尾段」相加即为客户端常用的整段局间倒计时长度。单位：毫秒。'
  },
  {
    key: 'nextHandLockedTailBeforeEndsMs',
    label: '锁座后至分配角色的尾段',
    group: 'nextHand',
    minMs: 0,
    maxMs: 120_000,
    description:
      '从锁座时刻起，到「分配角色」时刻（endsAt）之间的时间。与「锁座时刻」相加得到 `endsAt` 相对 `serverNow` 的偏移；请勿再单独配置 ends 总偏移，以免与锁座顺序矛盾。为 0 时锁座与分配角色同一时刻触发。单位：毫秒。'
  },
  {
    key: 'nextHandDealAfterEndMs',
    label: '分配角色后发牌延迟',
    group: 'nextHand',
    minMs: 0,
    maxMs: 120_000,
    description:
      '到达 `endsAt`（分配角色并落库）之后，再延迟多久执行发牌逻辑。用于角色展示、座位动画等。单位：毫秒。'
  },
  {
    key: 'nextHandStartAfterDealMs',
    label: '发牌后开局延迟',
    group: 'nextHand',
    minMs: 0,
    maxMs: 120_000,
    description:
      '本手未开鱿鱼轮、或开了轮但不展示开局说明（轮间提示关闭）时：发牌完成后再延迟多久调用 `controller.start`（看牌缓冲）。若本手展示鱿鱼开局说明，发牌后改由鱿鱼 afterDeal+pacing 独占，不再叠加本值。单位：毫秒。'
  }
]
