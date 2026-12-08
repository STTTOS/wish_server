export type SquidConfigFieldDef = {
  key:
    | 'squidMinParticipants'
    | 'squidPenaltyBb'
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
    key: 'squidRoundStartPacingMs',
    label: '鱿鱼轮开启弹层时长（ms）',
    description:
      '新开一轮血战鱿鱼时，中央提示（总鱼数等）展示时长；默认 7000（7s）。建议与 nextHandDealAfterEndMs 协调。',
    min: 0,
    max: 120_000
  },
  {
    key: 'squidRoundEndPacingMs',
    label: '鱿鱼轮结算弹层时长（ms）',
    description:
      '一轮鱿鱼罚金结算完成后的总结弹层展示时长；默认 8000（8s）。结束后再进入局间倒计时或下一手。',
    min: 0,
    max: 120_000
  }
]
