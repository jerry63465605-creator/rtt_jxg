# 改动文档：US-P5b 美国前奏 17204 振兴公共事业（2026-12-27）

## 1. 玩家口径

`17204 振兴公共事业`：`[持续][大萧条]检视牌堆前10张牌，选择并打出1张[状态卡]。打出[事件卡]后，可弃置[大萧条]和手牌共3张：打出1张[状态卡]。`

- 范围：完整实现（前奏 seg1 + persistent 明置 + 正式局「打出事件卡后」组合弃牌再打状态卡），并把「弃[大萧条]+手牌共N张」做成通用底座供 US-P5c/d 复用。
- 触发：美国**每次打出 EVENT 卡后**，`17204` 在桌面时武装一次可选机会。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `prelude/cards.js` | 新增 `17204`：`persistent:true`，seg1 `search_deck n:1, topN:10, pickType:'STATUS', to:'auto'`（照抄 `18004` seg1；查正式牌堆前10选 STATUS 明置桌面）。无前奏 seg2（第二段是正式局触发）。 |
| `rules.js` | `STATUS_EFFECTS['17204'] = { name, desc, from_prelude:true }`（只写 name/desc、不写 auto/trigger，纯显示，同 `18305`/`18308`/`18400`，否则 `view.table_status` 的 `status_config_of` 过滤使桌面卡不可见）。 |
| `rules.js` | 新增 `depression_table_cards` / `depression_discard_pool` / `arm_depression_offer` / `action_depression_play`：组合候选池 = 桌面 `[大萧条]` 卡（`game.table['美国']` ∩ `prelude.TAGS['大萧条']`）+ 美国正式手牌；候选 ≥ need 且有可打 STATUS 时武装 `game.depression_offer = {source:'17204', need:3}`；动作 `{drop:[...]恰好need张, play:手牌STATUS}` 或 `{skip:true}`，弃牌复用 `discard_table_card`/`discard_card`，打出状态卡复用 `play_status_card_impl`（不占名额，同 17850）。 |
| `rules.js` | 两处触发：`action_play_card` EVENT 分支单步结算收尾（`:35286`）+ `finish_event_card` 分步收尾（`:24832`），覆盖单步与分步 EVENT；`build_actions` 追加 `acts.depression_play=1`（仅美国阵营+offer 存在）；`view.depression_play` 下发 `{need, table_cands, hand_cands}`（仅美国阵营）；`do_action` 路由 `depression_play`。 |
| `play.js` | 新增 `update_depression_offer_box()`（仿 `update_us_depression_discard_box`）：弹框内一次选齐「弃桌面[大萧条]卡+手牌共 N 张」与「打出的 STATUS 卡」，确认/跳过；对 `us_depression_discard` 强制弃牌框设让位守卫；接入主 update 流程。 |

与现有持续卡影响正式局的口径对齐：`17204` 是 PRELUDE 卡，无 `STATUS_EFFECTS.trigger`，`arm_status_instant` 不会武装它；故与 `17555 大萧条的余波`（`us_depression_offer`）/ `17850 大清洗`（`su_purge_offer`）同款走 offer + 专属动作 + 白名单 + 客户端框，不套 ongoing/光环或 status_instant 窗口。

前奏 seg1 查的是【正式牌堆】（`deck:'formal'` 默认），`pickType:'STATUS'` 只限制能选哪张、不过滤候选（同 `18004`），`to:'auto'` 对 STATUS 走明置到桌面。

## 3. 真实测试

- `tools/_test_us_17206.js`（32 PASS / 0 FAIL）：US-P5b 后 `17204` 实装，第 2 组嵌套打出断言同步更新为「进入 17204 自身 seg1 的 search_deck(STATUS)」。
- `tools/_test_us_17204.js`（31 PASS / 0 FAIL）：TAGS / DSL / STATUS_EFFECTS 显示条目；前奏 seg1 检视正式牌堆前10选 STATUS 明置 + persistent 明置来源；正式局美国打 EVENT(17525 分步走完) 武装 offer + 白名单 + view 阵营裁剪 + 桌面卡可见；组合弃牌（桌面1+手牌2=3）免费打 STATUS；跳过；门禁/非法参数/候选不足/无 STATUS/无 17204 不武装。

## 4. 回归

- `node --check rules.js / play.js / prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；全部 26 个 `tools/_test_*.js` 编号测试通过。
- 改 `rules.js` 后需按 `rtt-server-ops` 重启服务器探活 HTTP=200（需用户授权）。
