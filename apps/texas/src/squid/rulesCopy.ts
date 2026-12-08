import { SQUID_MIN_PARTICIPANTS_HARD } from './bloodBattle'

export type SquidBloodBattleRulesInput = {
  penaltyBb: number
  minParticipants: number
}

/** 建房 / 进房规则弹层文案（与 `GET /game/config` → `squidGame.rulesText` 一致） */
export function buildSquidBloodBattleRulesZh(
  input: SquidBloodBattleRulesInput
): string {
  const unit = Math.max(1, Math.floor(input.penaltyBb))
  const minP = Math.max(
    SQUID_MIN_PARTICIPANTS_HARD,
    Math.floor(input.minParticipants)
  )
  return `血战鱿鱼（附加玩法，不影响牌型）

· 开局人数：牌桌已开启本玩法，且下一手发牌后在座人数达到 ${minP} 人时，将自动开始新一轮鱿鱼（发底牌后中央说明弹窗，停留后再进入首位行动）；不足 ${minP} 人不新开轮，待人数满足后再开。
· 开局库存：参与人数 N + 4 条鱿鱼。
· 单鱼基础罚金：每条鱿鱼 ${unit} BB。无鱼者向每位持鱼者支付：持鱼条数 × ${unit} BB × 档位倍数。
· 获鱼：独赢主池。（1）其他玩家皆弃牌，仅剩获胜者；（2）摊牌时，仍在场玩家中牌力唯一最大。主池平分不发鱼。
· 二次跑马：两跑均须同一人为唯一最大牌力方可获鱼。
· 第1、3条鱼须主动亮牌；其他玩家弃牌、获胜后自动亮牌，与 27o 一致。
· 结束：仅剩 1 人没鱼，或鱿鱼发完（先到先结）。
· 倍数：持鱼 1～2 条×1，3～4 条×2，5～6×4，7～8×8，9～10×16，11 条以上×32。
· 中途进房：本轮鱿鱼进行中须保持观战席，轮内不可入座；本轮结束、局间入座后随下一大轮一起开新轮（鱿鱼会持续进行，轮结自动开下一轮直至不满足人数）。
· 进房前知悉：中途退出时，若本轮结束时仍未获得任何鱿鱼，仍须支付罚金。`
}

/** @deprecated 使用 buildSquidBloodBattleRulesZh(当前配置) */
export const SQUID_BLOOD_BATTLE_RULES_ZH = buildSquidBloodBattleRulesZh({
  penaltyBb: 3,
  minParticipants: 3
})
