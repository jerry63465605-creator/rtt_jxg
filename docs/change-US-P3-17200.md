# 改动文档：US-P3 美国前奏 17200 蒂泽德使团（2026-12-26）

## 1. 玩家口径

`17200 蒂泽德使团`：`打出1张前奏手牌。[英国弃置1张手牌] 打出前奏牌堆顶的牌。`

用户裁定：**字面「若」语义——英国弃牌 → 美国才执行 seg2（打出前奏牌堆顶）**；英国不弃 / 手牌不足 → seg2 不执行。与标准 blocker（「除非对手弃牌，否则本段效果生效」，弃牌 = 阻止）方向相反。

由于 seg2 收益是「打出牌堆顶的牌」（不可撤销动作），不能用 11303 那种「先执行再抵消」等效变换，故在引擎新增 `blocker.invert` 反向模式。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `prelude/engine.js` | `askBlocker`：`P.pending` 增 `invert:!!b.invert`；`!payable.length` 且 invert 时返回 `'skip'`（无人能弃牌→跳过本段）；`prompt` 按 invert 区分 |
| `prelude/engine.js` | `runSegment`：`if (rB==='skip') return 'skip'` |
| `prelude/engine.js` | `enemyAnswer`：弃牌分支 `pd.invert` 时调 `runSegment(...,{blockerDone:true})` **执行**本段效果（非阻止）；都问完（全 pass）分支 `pd.invert` 时**不执行**效果直接收尾 |
| `prelude/view.js` | ask_enemy 透传 `invert:!!pd.invert` |
| `play.js` | ask_enemy 标题/提示按 `pd.invert` 切换为「触发对方效果」/「弃置 N 张手牌可触发对方效果，跳过则不执行」；动作名 `prelude_enemy_answer` 不变 |
| `prelude/cards.js` | 新增 `17200`：`seg1 play_prelude_hand n:1`；`seg2 blocker(英国, discard_hand n:1, invert:true) + play_prelude_top n:1` |

`invert` 默认 false，现有「弃牌阻止」blocker 卡（14903/18409/17208/17209/17210/11303/11306 等）行为零变化。

## 3. 真实测试（`tools/_test_us_17200.js`，15 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：进牌堆与结构、seg1 直接打出 1 张前奏手牌、seg2 挂起 `ask_enemy(英国, invert:true)`、英国弃牌→美国打出前奏牌堆顶（含日志「触发了本段效果」）、英国不弃→不打顶、英国无手牌→本段不结算不卡死。

## 4. 回归

- `node --check prelude/engine.js` / `prelude/view.js` / `play.js` / `prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）。
- 既有标准 blocker：`_test_jp_18409.js` 17/0、`_test_ask_enemy.js` 14/0、`_test_us_17208_17210.js` 23/0、`_test_it_11303.js` 19/0、`_test_it_11306.js` 19/0 全绿。
- 改 `prelude/engine.js` + `play.js` 后需重启服务器探活 HTTP=200。
