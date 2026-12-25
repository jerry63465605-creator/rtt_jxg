# 改动文档：US-P4 美国前奏 17201 隔离演说（2026-12-26）

## 1. 玩家口径

`17201 隔离演说`：`[紧张度+1] 所有敌方国家损耗1张前奏牌。获得1分。[除非任一敌方国家弃置1张手牌] 美国结束中立。`

玩家两轮裁定：① 美国立刻结束中立、执行正式的一切结束中立效果；② 17555「大萧条的余波」希望触发（它是开局自带桌面状态，`setup` 的 `INITIAL_STATUS`，前奏期 `game.table['美国']` 已含 17555）。

## 2. 现有实现问题盘点

1. **引擎缺口**：`prelude/engine.js` 无 `end_neutrality` op，prelude deps 未注入 `endNeutral`。
2. **【核心死锁】前奏期白名单不含 `us_depression_use`**：`build_actions_inner`（`rules.js:33045`）在前奏期早退 `return acts`，只给前奏动作 + `debug_prelude_only`。即使 `end_neutral` 设 `us_depression_offer=true`，客户端 `view.actions` 也拿不到 `us_depression_use` → `send_action` 静默不发 → 17555 奖励按钮点不出来。`do_action:41520` 路由本身可达（非前奏动作，无前奏守卫拦截）。
3. seg2 blocker 方向：卡面「除非任一敌方弃牌」= 标准 blocker（`enemies:true`，多目标队列「任一弃牌即阻止」已支持），无需改引擎 blocker。
4. 不 defer、不翻转 active；幂等由 `end_neutral` 自身保证。

## 3. 架构落点

| 文件 | 改动 |
|---|---|
| `rules.js` | prelude deps 注入 `endNeutral: (g,nation,reason)=>end_neutral(g,nation,reason)`（不 defer） |
| `rules.js` | `build_actions_inner` 前奏早退块 `return acts` 前追加：`game.us_depression_offer && 美国阵营 && table_has(17555)` → `acts.us_depression_use=1`（与正式期 `:33797` 同款条件，放 `myTurn` 块外，动作本身有阵营门禁） |
| `prelude/engine.js` | `applyEffect` 新增 `end_neutrality` op，调 `deps.endNeutral(game, who, reason)` |
| `prelude/cards.js` | 新增 `17201`：seg1 `tension+1` + `attrition_prelude n:1` + `score n:1`；seg2 `blocker{enemies:true,discard_hand n:1}` + `end_neutrality{nation:'美国',reason:'隔离演说'}` |

全部复用正式权威函数 `end_neutral`（`rules.js:27821`）与动作 `action_us_depression_use`（`:38410`）；`end_neutral` 不 defer 且桌面有 17555 时自动设 `us_depression_offer=true`，弃牌换 `<美国>` +1 计分标记。`game.neutral` 在前奏 `init` 与进正式局时都不重置，前奏期结束中立自然延续到正式局。

## 4. 真实测试（`tools/_test_us_17201.js`，27 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：进牌堆与开局自带 17555、seg1、blocker 问轴心三国、任一敌方弃牌阻止（仍中立、17555 不触发）、全不弃→立刻结束中立（reason/neutral_reason/view.neutral/派生禁战禁建解除）+ 17555 触发 + **白名单含 `us_depression_use`** + 奖励动作弃牌换标记、敌方无手牌直接结束中立、幂等。

## 5. 回归

- `node --check rules.js` / `prelude/engine.js` / `prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；既有中立/blocker/白名单测试不退化。
- 改 `rules.js` 后需重启服务器探活 HTTP=200。
