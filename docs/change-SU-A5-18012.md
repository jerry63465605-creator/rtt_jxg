# 改动文档：SU-A5 苏联军备 18012 自由德国全国委员会（2026-12-25）

## 1. 玩家口径

`18012 自由德国全国委员会`：德国的计分阶段开始时：本回合内德国每损耗过1张牌，损耗1张牌。

玩家确认：
1. (A) 第二个「损耗1张牌」仍损耗**德国**牌库（`attrition_passive(game,'德国',n)`）。
2. 「本回合」= 德国自己的**国家回合**（`freq_key = game.turn + ':' + turn_owner`），不是 `game.turn`（整轮）。
3. 「卡住德国，等苏联确认是否发动军备后，才继续德国」= 现成响应栈机制，不新增挂起/让权代码。

## 2. 架构落点

`type='ARMAMENT'`，走 `rules.js` `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 双表；
齐备后 `isCardImplemented` 为真，自动进苏联前奏牌堆。

## 3. 复用与实现

| 能力 | 复用对象 |
|---|---|
| 本回合损耗计数 | `attrition_cards`（`rules.js:1704`，全部损耗唯一底层漏斗）：`nation==='德国'` 且 `lost.length` 时按 `freq_key(game)` 累加到 `game.ongoing.germany_attrition_by_turn[key]`；跨国家回合/整轮凭 key 天然隔离，不手动清零（同 `rtt-turn-system` / `freq_key`） |
| 触发 | `RESPONSE_EFFECTS['18012']`：`on:'scoring'`，filter `side===ALLIES && ctx.nation==='德国'` 且当前 freq_key 计数 > 0 |
| 效果 | `RESPONSE_EFFECT_IMPL['18012']`：读当前计数 n → `attrition_passive(game,'德国',n)` → `{ok, desc}`（单段直接结算） |
| 卡住德国等苏联表态 | 现成响应栈：`request_responses('scoring')` 命中 `18012` → `push_response_frame` + `handoff_to('allies','response')` 锁德国、让权苏联 → `build_actions` 响应窗口 gate 冻结德国 `next_phase` → 苏联 `trigger_response`/`pass_response` 后 `response_reconcile_active` 交还德国。与 `18305`/`18311`/`18312`/`18318` 同构 |

> 这是首张「他国（德国）计分阶段触发我方（苏联）军备卡」的 `on:'scoring'` 卡；
> `phase_scoring(game, nation)`（`rules.js:28437`）对每个国家计分阶段都派发 `scoring`，机制天然支持，无需新派发点。

## 4. 真实测试（`tools/_test_su_18012.js`，27 PASS / 0 FAIL）

真实 `rules.setup` + `rules.action` 路径：注册与进牌堆、`attrition_cards` 计数按德国国家回合（freq_key）累加且跨国/跨轮隔离、
filter 门禁、**德国计分阶段被响应窗口冻结**（`next_phase` 被拒、`block_reason` 含 pending_trigger、操作权在 Allies）、
苏联 `pass_response` 归还德国且不额外损耗、苏联 `trigger_response`（带 `drop` 付军备代价）后德国牌库按计数 n 再损耗 n 张、计数=0 不压帧。

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；SU-A1 46/0、SU-A2 39/0、SU-A3 25/0、SU-A4 35/0 无回归。
- `tools/_run_smoke_report.js`：115 脚本，唯一未登记失败 `_smoke_17535_delegate_return.js` 为已登记过期断言，**零新增失败**。
