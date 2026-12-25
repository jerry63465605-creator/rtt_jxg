# 改动文档：IT-A3 意大利军备 11315 罗马尼亚军团国（2026-12-26）

## 1. 玩家口径

`11315 罗马尼亚军团国`：`计分阶段开始时：在<巴尔干>消灭1支敌方国家陆军。`

与 `18314 我们决不投降`（`rules.js:18672`/`:19696`）完全同构，仅换行动国（英国→意大利）、地区（不列颠→巴尔干）、阵营（ALLIES→AXIS）。复用 `18314` 的预检与「联军同格取第一支/按 choice」口径，无新增需裁定项。

## 2. 架构落点（`rules.js`）

- `RESPONSE_EFFECTS['11315']`：`on:'scoring'`，filter `side===AXIS && (!ctx.nation || ctx.nation==='意大利') && eliminate_candidates(g,'意大利',巴尔干,'army').length>0`（无敌方陆军就不问，避免白付弃牌代价）。
- `RESPONSE_EFFECT_IMPL['11315']`：照抄 `18314`，`eliminate_candidates(game,'意大利',巴尔干,'army')`，候选 ≥2 时按 `choice` 取、否则取第一支，`eliminate_piece(...,{type:'army'})` 返回 `{ok,desc}`。
- 双表齐备后 `isCardImplemented` 为真，自动进意大利前奏牌堆。

## 3. 复用（禁止手写遍历）

| 能力 | 复用对象 |
|---|---|
| 敌军候选/消灭 | `eliminate_candidates` / `eliminate_piece`（`rules.js:10847` / `:10865`） |
| 标签 | `piece_candidate_label` |
| 阵营 | `faction_of_nation`（意大利属 axis，敌方为 allies） |
| 地区 | `data.id_of('巴尔干')` = 12（land） |

## 4. 真实测试（`tools/_test_it_11315.js`，16 PASS / 0 FAIL）

真实 Episode 2 盘面 + `_internal` 原子：注册双表与进牌堆、filter 门禁（scoring/意大利/axis/预检无敌军不触发）、impl 消灭巴尔干 1 支敌方陆军且不误伤己方/轴心、联军同格按 choice 选目标、无敌军如实报原因。

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）。
- 改 `rules.js` 后需重启服务器探活 HTTP=200。
