export type SquidConfigFieldDef = {
  key:
    | 'squidMinParticipants'
    | 'squidPenaltyBb'
    | 'squidRoundStartAfterDealMs'
    | 'squidRoundStartPacingMs'
    | 'squidRoundStartInterRoundPacingMs'
    | 'squidRoundEndPacingMs'
  label: string
  description: string
  min: number
  max: number
}

export const squidConfigFieldDefinitions: SquidConfigFieldDef[] = [
  {
    key: 'squidMinParticipants',
    label: '鱿鱼开局最少人数',
    description:
      '一轮鱿鱼快照所需最少参与者；硬下限 3，不可配置为 2。房间内在桌且非观战等待鱿鱼轮的玩家数达到该值才会开启新轮。',
    min: 3,
    max: 9
  },
  {
    key: 'squidPenaltyBb',
    label: '单鱼罚金（大盲倍数）',
    description:
      '结算时：持鱼者的应收 = 条数 × 本值 × 房间大盲 × 条数档位倍数。默认 3 BB（行业常见基础单价）。',
    min: 1,
    max: 20
  },
  {
    key: 'squidRoundStartAfterDealMs',
    label: '发牌后至鱿鱼开局弹层（ms）',
    description:
      '本手开鱿鱼轮且展示说明弹窗时：发底牌并下发 squid-round-started 后，客户端再延迟多久弹出。与 pacing 一起独占「发牌→start」窗口。默认 1500。',
    min: 0,
    max: 120_000
  },
  {
    key: 'squidRoundStartPacingMs',
    label: '首轮鱿鱼开局说明停留（ms）',
    description:
      '本房第一次开鱿鱼轮（roundIndex=1）时说明弹窗停留（默认 7000）。服务端发牌后只等 afterDeal+本值再 start。客户端可按 pacing 自动关，或在首位行动时提前关。',
    min: 0,
    max: 120_000
  },
  {
    key: 'squidRoundStartInterRoundPacingMs',
    label: '轮间鱿鱼开局说明停留（ms）',
    description:
      '同一房间再次开鱿鱼轮（roundIndex>1）时说明弹窗停留（默认 3200）。受 App 客户端开关「轮间鱿鱼开局提示」控制；关闭时不展示弹窗且不占用发牌→start 窗口。',
    min: 0,
    max: 120_000
  },
  {
    key: 'squidRoundEndPacingMs',
    label: '鱿鱼轮结算弹层时长（ms）',
    description:
      '结算弹层展示时长（载荷 pacingMs，默认 8000）。客户端按此时长展示；服务端在鱿鱼轮结时把局间倒计时推送延至 afterGameEnd+本值之后，避免倒计时与结算弹窗重叠。game-end 到弹出间隔用 nextHandCountdownPushDelayMs。',
    min: 0,
    max: 120_000
  }
]
