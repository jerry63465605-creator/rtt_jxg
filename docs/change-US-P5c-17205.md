# 改动文档：US-P5c 美国前奏 17205 整顿经济（2026-12-27）

## 1. 玩家口径

`17205 整顿经济`：`[持续][大萧条]<美国>增加1个计分标记。计分阶段开始时，可弃置[大萧条]和手牌共3张：弃置[大萧盘的余波]。`

- 触发国：**仅美国计分阶段开始时**。
- 17555 不在桌面时：**不武装机会**（无可弃置目标，避免白付 3 张代价）。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `prelude/cards.js` | 新增 `17205`：`persistent:true`，seg1 `marker space:'美国' delta:1`（复用 `marker` op → `add_marker`，参与正式计分）。无前奏 seg2。 |
| `rules.js` | `STATUS_EFFECTS['17205']` 显示条目（`from_prelude:true`）。 |
| `rules.js` | **泛化 US-P5b 底座**：新增 `DEPRESSION_FOLLOW = { '17204':{need:3,follow:'play_status',...}, '17205':{need:3,follow:'discard_17555',...} }`；`arm_depression_offer(game,nation,source)` 按 source 取配置，`discard_17555` 前置 `table_has(17555)`；`action_depression_play` 按 `off.follow` 分派后续——`play_status` 走 `play_status_card_impl`，`discard_17555` 走 `discard_table_card(game,'美国',17555)` 并清 `us_depression_offer`。17204 两处 EVENT 触发改传 `'17204'`。 |
| `rules.js` | `phase_scoring` 入口 `!opts.silent && !opts.__afterIntercept && nation==='美国'` 时调 `arm_depression_offer(game,'美国','17205')`。 |
| `rules.js` | `view.depression_play` 增 `source`/`follow`；`build_actions` 与 view 的来源门禁从硬编码 `17204` 改为 `table_has(game,'美国',game.depression_offer.source)`。 |
| `play.js` | `update_depression_offer_box` 按 `dp.follow` 分支：`discard_17555` 隐藏状态卡按钮组、标题/文案改「整顿经济 / 弃置[大萧盘的余波]」、确认只发 `{drop}`（不发 `play`）。 |

## 3. 与 17555 的联动（排查确认）

17555 两条效果均**不在 `end_neutral` 内结算**：①「打事件/状态弃牌」是 `action_play_card` 前置门禁（`:34413`），只要 17555 在桌面即生效；②「结束中立加标记」的触发开关在 `end_neutral`（`:27866`），实际结算在 `action_us_depression_use`（`:38446`）与 `resolve_pending_neutral_effects`（`:27888`）。17205 弃置 17555 后，两条效果随各自 `table_has(game,'美国',17555)` 门禁自然失效，与卡面「弃置[大萧盘的余波]」战略价值一致。

## 4. 真实测试

- `tools/_test_us_17205.js`（32 PASS / 0 FAIL）：结构/TAGS/显示条目；前奏 seg1 `<美国>+1 计分标记` + persistent；正式局 `next_phase` 进美国计分阶段武装 offer + 白名单 + view 阵营裁剪 + source/follow；组合弃 3 张 → 弃置 17555 并清 `us_depression_offer`；跳过；门禁/非法参数/忽略 play；不武装情形（17555 不在、无 17205、候选不足、非美国计分阶段）。
- `tools/_test_us_17204.js`（31 PASS / 0 FAIL）：底座泛化后 17204 无回归。

## 5. 回归

- `node --check rules.js / play.js / prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；全部 27 个 `tools/_test_*.js` 编号测试通过。
- 改 `rules.js` 后需按 `rtt-server-ops` 重启服务器探活 HTTP=200（需用户授权）。
