# 改动文档：德国军备 14909 88mm 防空炮（2026-12-27）

## 1. 玩家口径

- `14909 88mm 防空炮`：德国陆军被攻击时：使其在本次战斗中不会被移除，然后消灭发起该陆战的敌方陆军。
- 触发限制：仅限**敌方陆军发起单位**发起的陆战；受击方必须是**德国陆军**。
- 保护范围：仅保护该支受击德国陆军，只在本次战斗有效（`battleOnly`）。
- 消灭目标：精确消灭本场记录到的敌方陆军发起单位。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `cards.js` | `14909` 卡面文案更新为新效果。 |
| `rules.js` | `guard_card_candidates` 新增可选参数 `attacker_piece`，并把 `attacker_piece` 写入筛选 ctx；`do_battle_inner` 的 guard 分支传入 `opt.from \|\| null`。 |
| `rules.js` | 新增 `RESPONSE_EFFECTS['14909']`：`suspend:true`、`trigger.on:'piece_attacked'`；filter 要求 `side===AXIS`、陆战、受击方为在场德国陆军、`ctx.attacker_piece` 为在场敌方陆军（`piece_type==='army'` 且阵营非轴心）。 |
| `rules.js` | 新增 `RESPONSE_EFFECT_IMPL['14909']`：给受击德国陆军注册 `protect`（带 `piece` 精确匹配、`battleOnly:true`），返回 `after_replay.eliminate_attacker` 标记。 |
| `rules.js` | guard 结算分支：调用 response impl 时传入 `attacker_piece`；对返回 `after_replay` 的保护卡，重放战斗时跳过空军代受/抵消挂起并同步结算；重放成功后按记录精确消灭敌方陆军发起单位，发起单位缺失或已离场则跳过消灭并写日志。 |
| `rules.js` | `do_battle_inner` 支持仅供该重放使用的 `opt.initiator_gone`：发起单位在保护卡结算前离场时，不因发起单位校验失败而阻断已成立战斗的保护结算。 |
| `tools/_test_14909_88mm_aa.js` | 新增 14909 测试（56 项）。 |

## 3. 复用点

- 保护窗口/军备代价/弃牌消耗：复用既有 `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` + `guard_cards` / `resolve_battle` / `charge_armament_cost` 流程，无新增动作与客户端改动。
- 保护修正器：复用 `register_modifier` / `is_protected` / `battleOnly` 清理逻辑。
- 消灭：复用 `eliminate_piece` 原子（带 `{ type:'army' }` 精确校验目标）。
- 战斗重放：复用 `battle_replay_opt` 与 `resume:true` 的同场战斗语义。

## 4. 真实测试

- `tools/_test_14909_88mm_aa.js`（56 PASS / 0 FAIL）：注册与卡面；filter 真值表（敌方陆军发起为真；同盟视角、缺 ctx、海战、非德国陆军、受击海军、无发起单位、海军发起、轴心陆军发起、发起单位不在场为假）；`guard_card_candidates` 仅对敌方陆军发起返回 14909；真实 `play_card` 发起陆战进入 guard → 缺 `drop` 被拒且不扣牌 → 带 `drop` 弃 1 张德国手牌 → 德国陆军保住、英国陆军发起单位被消灭、卡进弃牌堆、无挂起与 `battleOnly` 残留；德国同地区有空军时不进入代受且空军保留；不使用保护卡时原战斗正常结算且卡不消耗；海军发起陆战不触发 14909；同回合第二场战斗不受上一场保护影响；结算前发起单位离场时仍完成保护并跳过消灭。

## 5. 回归

- `node --check rules.js` / `node --check cards.js` / `node --check play.js`：OK。
- `tools/check_reuse.js`：A/B/C 无问题。
- 模块 `tools/_test_*.js` 全部通过（35 个脚本，含新增 14909 56/0）。
- `tools/_real_test_15410_bushido.js` 18/0、`tools/_smoke_protect_battle.js` 22/0、`tools/_real_test_17811_bureau_guard.js` 21/0、`_smoke_17817_guard.js` 全通过。
- `tools/test_basic_cards.js` 288/9（既有基线）、`tools/test_event_cards.js` 205/0、`tools/test_supply.js` 39/0。
- 未改客户端；按约定未重启游戏服务器。
