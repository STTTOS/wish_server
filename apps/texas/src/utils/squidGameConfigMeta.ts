export type SquidConfigFieldDef = {
  key:
    | 'squidMinParticipants'
    | 'squidPenaltyBb'
    | 'squidRoundStartAfterDealMs'
    | 'squidRoundStartPacingMs'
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
      '本手开鱿鱼轮时：发底牌并下发 squid-round-started 后，客户端再延迟多久展示说明弹窗。与 pacing 一起独占「发牌→start」窗口，此时不再使用 nextHandStartAfterDealMs。默认 1500。',
    min: 0,
    max: 120_000
  },
  {
    key: 'squidRoundStartPacingMs',
    label: '鱿鱼开局说明弹层停留（ms）',
    description:
      '本手开鱿鱼轮时：说明弹窗展示后的停留（默认 7000）。服务端发牌后只等 afterDeal+本值再 start；与 nextHandStartAfterDealMs 互斥。客户端按 pacingMs 自动关，亦可在首位 player-action-required 时提前关。',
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
