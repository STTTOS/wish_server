# 血战鱿鱼 · 分批落地计划

## 已拍板规则摘要

- 模式：血战；库存 **N+4**；结束：**仅剩 1 人无鱼** 或 **鱼发完**（先到先结）。
- 结算：每位无鱼者向每位持鱼者付 `条数 × squidPenaltyBb × 大盲 × 档位倍数`；档位阈值 1/3/5/7/9/11/13 → 1/2/4/8/16/32/32。
- 获鱼：**独赢主池**（弃牌仅剩胜者 / 摊牌唯一最大牌力）；摊牌须参与亮牌；平分不发；**二次跑马两跑同一人均为唯一最大**才发鱼。
- 人数：配置 `squidMinParticipants`（硬下限 3）；轮内新入座 **观战至本轮鱿鱼结束**。
- 开课：房间 `squidGameEnabled`；开局 <3 人等待，≥3 或后续入座满足后开新轮。

## 批次

| 批次  | 范围                                                                                                         | 状态 |
| ----- | ------------------------------------------------------------------------------------------------------------ | ---- |
| **1** | core 纯函数；server schema/建房/`/game/config`/squidGameConfig/运行时 Web 配置；内存 `roomSquidRuntime` 骨架 | ✅   |
| **2** | `drainTexasDomainEvents` 发鱼/终局；`squidSettle*` 入账（仿 27o 余额裁剪）；`PlayerMatchRecord`              | ✅   |
| **3** | `texas-ws-contract`：`squid` 状态、轮开/轮结事件、`settleList` 字段；hydrate                                 | ✅   |
| **4** | RN：建房开关+规则 Tooltip；中央 Modal+pacing；座位鱼 Icon；观战门闩；结算列「鱿鱼输赢」                      | ✅   |
| **5** | RN/Web 战绩 subtitle/Icon；texas-web 运维字段（已完成配置项）                                                | 部分 |

## Pacing 建议（可调）

- `squidRoundStartPacingMs`：默认 2800，插在 **nextHandDealAfterEndMs** 之前或叠加在局间结算后。
- `squidRoundEndPacingMs`：默认 4200，在鱿鱼轮结 Modal 后、再推 `next-hand-countdown`。
