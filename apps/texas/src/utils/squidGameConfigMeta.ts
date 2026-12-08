export type SquidConfigFieldDef = {
  key:
    | 'squidMinParticipants'
    | 'squidPenaltyBb'
    | 'squidRoundStartAfterDealMs'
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
      '发底牌之后，客户端再延迟多久展示「血战鱿鱼已开启」。默认 1500；由 WS afterDealMs 下发。弹窗在首位 player-action-required 时关闭，不再固定展示 7s。',
    min: 0,
    max: 120_000
  },
  {
    key: 'squidRoundEndPacingMs',
    label: '鱿鱼轮结算弹层时长（ms）',
    description:
      '结算弹层展示时长（载荷 pacingMs，默认 8000）；仅客户端计时。game-end 到弹出之间的间隔改用运行时 nextHandCountdownPushDelayMs。',
    min: 0,
    max: 120_000
  }
]
