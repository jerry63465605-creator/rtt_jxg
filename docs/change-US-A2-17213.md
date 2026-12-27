# 改动文档：US-A2 美国军备 17213 企业号航空母舰（2026-12-27）

## 1. 玩家口径

- `17213 企业号航空母舰`：发起或被发起海战后：在战斗地区建设1支海军。

解释：触发主体为**美国**（不论美国是海战发起方还是被发起方/被击沉一方），触发时点是海战结算后；预检战斗海域 `can_build_at(美国, sp, 'navy')`，不可建设时不弹窗（避免白付「弃1张手牌」的军备代价）。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `rules.js` | `RESPONSE_EFFECTS['17213']`：`actor:'美国'`，`trigger:{ on:'battle' }`；`filter` 判定 `!g._armamentBattling`、`side===ALLIES`、`ctx.kind==='sea'`、美国参战（`ctx.nation==='美国' \|\| ctx.victimNation==='美国' \|\| ctx.result.removed_nation==='美国'`，最后一项兜底空军代受/被移除分支），并对 `Number(ctx.space)` 做 `can_build_at(g,'美国',sp,'navy').ok` 预检。 |
| `rules.js` | `RESPONSE_EFFECT_IMPL['17213']`：照 `14921` 装甲掷弹兵范式，`sp = Number(ctx && ctx.space)` 非法则返回失败描述；`game._armamentBattling = true`，`try { build_piece(game,'美国','navy',sp) } finally { game._armamentBattling = false }`，返回 `{ ok, desc: '在<地区>建设 1 支海军' }` 或失败原因。 |

## 3. 复用点

- 军备卡触发/付代价（弃 1 张手牌）/放弃/消耗与入弃牌堆：全部走既有 `RESPONSE_EFFECTS` + `RESPONSE_EFFECT_IMPL` 响应栈（`request_responses` → `trigger_response` → `pass_response`），不新增机制、不改客户端。
- 海战触发时点：沿用 `battle` 派发点（`do_battle` → 响应栈），与 `18013` 等既有战斗触发卡一致。
- 建设：`can_build_at` 预检 + `build_piece` 执行；`_armamentBattling` 防递归与同类军备卡一致。
- 日志/弃牌/离桌/窗口关闭：均由响应栈统一处理，测试已验证。

## 4. 真实测试

- `tools/_test_us_a2.js`（45 PASS / 0 FAIL）：注册与前奏 Episode 2 入牌堆；`trigger.filter` 真值表（美国发起/美国被发起/空军代受兜底为真；陆战/非美国/轴心视角/不可建海域/缺地区/`_armamentBattling`/海战残留敌军为假）；真实流程①美国发起对<东太平洋>海战 → 弹窗 → 不带 `drop` 被拒 → 带 `drop` 弃 1 张手牌 → 在战斗海域建 1 支美国海军 → 卡离桌进美国弃牌堆 → 日志含卡名 → 窗口关闭 → `_armamentBattling` 复位；真实流程②日本海战移除美军 → 美国阵营弹窗 → 弃牌在战斗海域重建；放弃用例不建设、不消耗、窗口关闭；陆战/不可建海域不触发且不消耗；`impl` 缺战斗地区返回失败。

## 5. 回归

- `node --check rules.js` / `node --check play.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- 模块 `tools/_test_*.js` 全部通过（含 `_test_us_a2.js` 45/0、`_test_us_a1.js` 73/0）。
- `tools/test_basic_cards.js`：288/9（基线一致）；`tools/test_event_cards.js`：205/0；`tools/test_supply.js`：39/0。
- 只改 `rules.js`（新增 41 行）与新增测试/文档，未改客户端；按约定未重启游戏服务器。
