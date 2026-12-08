/** 建房 Tooltip / 规则说明（血战鱿鱼） */
export function buildSquidBloodBattleRulesZh(penaltyBb: number): string {
  const unit = Math.max(1, Math.floor(penaltyBb))
  return `血战鱿鱼（附加玩法，不影响牌型）

· 开局库存：参与人数 N + 4 条鱿鱼。
· 单鱼基础罚金：每条鱿鱼 ${unit} BB。无鱼者向每位持鱼者支付：持鱼条数 × ${unit} BB × 档位倍数。
· 获鱼：独赢主池。（1）其他玩家皆弃牌，仅剩获胜者；（2）摊牌时，仍在场玩家中牌力唯一最大。主池平分不发鱼。
· 二次跑马：两跑均须同一人为唯一最大牌力方可获鱼。
· 第1、3条鱼须主动亮牌；其他玩家弃牌、获胜后自动亮牌，与 27o 一致。
· 结束：仅剩 1 人没鱼，或鱿鱼发完（先到先结）。
· 倍数：持鱼 1～2 条×1，3～4 条×2，5～6×4，7～8×8，9～10×16，11 条以上×32。
· 中途进房：本轮鱿鱼进行中须保持观战席，轮内不可入座；本轮结束、局间入座后随下一大轮一起开新轮（鱿鱼会持续进行，轮结自动开下一轮直至不满足人数）。
· 至少 3 人方可开启一轮鱿鱼。
· 进房前知悉：中途退出时，若本轮结束时仍未获得任何鱿鱼，仍须支付罚金。`
}

/** @deprecated 使用 buildSquidBloodBattleRulesZh(当前配置) */
export const SQUID_BLOOD_BATTLE_RULES_ZH = buildSquidBloodBattleRulesZh(3)
