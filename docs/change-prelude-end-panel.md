# 前奏结束后自动清理前奏面板（2026-12-27）

## 1. 问题

结束前奏阶段后，阶段面板仍残留前奏的“本张牌已结算完毕 / 进入卡牌阶段 ▶”分步框，必须手动刷新页面才消失。

## 2. 根因（真实引擎 + jsdom 复现）

- 服务端 `endPrelude` 后 view 已正确 `prelude.active=false / ended=true`，正式阶段字段也已切换（`phase_nation/phase_name/phase_step`）。
- 但客户端 `play.js:update_prelude_ui()` 在 `!P.active` 分支只隐藏 `prelude_tension`、`prelude_hand_row`、`prelude_deck_toggle` 就 `return`：
  - `#prelude_resolve_box` 未被隐藏，继续显示“进入卡牌阶段 ▶”按钮；
  - `#prelude_peek_modal`、`#prelude_deck_list`、前奏占用的 `#ask_box` 也未清理。
- 手动刷新时 HTML 初始 `class="hide"` 重置了这些元素，所以刷新后正常。

## 3. 修复

| 文件 | 修改 |
|---|---|
| `play.js` | `update_prelude_ui()` 的 `!on` 分支在 `if (P)` 时补充：隐藏 `#prelude_resolve_box` / `#prelude_peek_modal` / `#prelude_deck_list`，复位 `prelude_deck_panel_open`、`prelude_cost_picked`、`prelude_swap_mode`，清理 `prelude_choice` / `prelude_pick_space` 占用的 ask box。Standard 局（`view.prelude == null`）不触发前奏清理。 |
| `play.html` | 资源版本串 `20261227a → 20261227b`（7 处）。 |
| `tools/_dom_test_prelude_end_transition.js` | 新增 jsdom 回归：前奏 settled → endPrelude 正式 view，同一页面 `on_update` 无需刷新。 |
| `tools/_test_prelude_seg2_text.js` | 静态版本串断言同步到 `20261227b`。 |

## 4. 验证

- `tools/_dom_test_prelude_end_transition.js` **25 PASS / 0 FAIL**：前奏 settled 时 `#prelude_resolve_box` 可见；切到 endPrelude 后的正式 view 后，分步框/选牌弹框/前奏牌库列表/紧张度/前奏手牌行/前奏牌库按钮全部隐藏，前奏 ask box 清理，正式面板（德国 / 资源再分配 / 1/7）和正式手牌正常渲染；Standard 局 `on_update` 无异常。
- `tools/_test_prelude_seg2_text.js` 26/0；模块 `tools/_test_*.js` 全部通过。
- `node --check play.js` 通过。
- 本次仅改静态客户端，不改 `rules.js`，无需重启服务器；浏览器刷新加载 `20261227b` 后即生效。
