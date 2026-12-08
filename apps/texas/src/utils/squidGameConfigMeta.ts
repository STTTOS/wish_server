export type SquidConfigFieldDef = {
  key:
    | 'squidMinParticipants'
    | 'squidPenaltyBb'
    | 'squidRoundStartAfterRolesMs'
    | 'squidRoundStartPacingMs'
    | 'squidRoundEndAfterGameEndMs'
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
    key: 'squidRoundStartAfterRolesMs',
    label: '分角色后至鱿鱼开局弹层（ms）',
    description:
      'player-roles-assigned 与 squid-round-started 之间的缓冲；仅当本手会下发 squid-round-started 时生效（人数不足、已有 active/settling 轮等不开轮则无等待）。默认 1200（1.2s）。',
    min: 0,
    max: 120_000
  },
  {
    key: 'squidRoundStartPacingMs',
    label: '鱿鱼轮开启弹层时长（ms）',
    description:
      'squid-round-started 载荷 pacingMs + 服务端发牌前等待；无 squid-round-started 则不占用。默认 7000（7s）。插入点为分角色之后、发底牌之前。',
    min: 0,
    max: 120_000
  },
  {
    key: 'squidRoundEndAfterGameEndMs',
    label: 'game-end 后至鱿鱼轮结弹层（ms）',
    description:
      '仅在本手触发鱿鱼轮结时：game-end（摊牌结算）与 squid-round-settling/ended 之间的缓冲，便于看清底牌与最大牌型。默认 4000（4s）；0 为紧接弹出。',
    min: 0,
    max: 120_000
  },
  {
    key: 'squidRoundEndPacingMs',
    label: '鱿鱼轮结算弹层时长（ms）',
    description:
      'squid-round-ended 中央总结弹层展示时长（载荷 pacingMs）；默认 8000（8s）。弹层后再进入局间倒计时或下一手。',
    min: 0,
    max: 120_000
  }
]
