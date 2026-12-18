# 改动文档：B11 回归 — 卡佩里尼真实打出建设陆军后 15247 贵在行动无法发动（2026-12-19）

## 1. 玩家口径（原话）

> 卡佩里尼打出德国建设陆军，触发贵在行动时，无法触发。

## 2. 现状 / 探针证据（含代码行）

只读探针 `tools/_probe_17729_status_window.js`（真实引擎路径：setup → 17729 play_card → resolve_italy_chain 'play' → 真实 play_card 15200）实测：

```
status_instant 已武装: [{card_id:"15247#1", nation:"德国", window:"after_build_army", space:5, by:"德国"}]
15247 ready = true | ready_space = 5
awaitingPlay = {nation:"德国", card:"15200#1", played:true}
view.actions = [log, finish_italy_chain, propose_rollback, debug_*...]
>>> 含 activate_status ? false          ← bug

对照A（直接打出建设陆军，无卡佩里尼链）：
>>> 含 activate_status ? true | ["activate_status:15247#1", "activate_status"]
```

| 环节 | 状态 | 证据 |
|---|---|---|
| 窗口武装 | ✅ 正常 | `status_instant` 含 15247（by=德国），`view.table_status.ready=true` |
| 服务端执行入口 | ✅ 正常 | 直接 `activate_status` 报"请指定战斗地区"，即通过 owner/窗口闸门 |
| **白名单发送权** | ❌ 缺失 | `build_actions` 的 `awaitingPlay` 分支（`rules.js:32959`）排他 return，未登记 `activate_status` |

根因一句话：`d0897b4`（卡佩里尼真实重打）新增的 `awaitingPlay` 排他分支丢了 `register_status_actions`，命中白名单死锁（通用教训 18）——客户端 `send_action` 查不到 `activate_status:15247#1` 就静默不发，玩家看到可点却点不动。这是 11-05 已修 B11 之上的**新回归**，不是窗口武装机制（B11 原方案）失效。

## 3. 修法（表格）

| # | 位置 | 改法 | 为什么 |
|---|---|---|---|
| 1 | `rules.js:32959` `awaitingPlay` 分支 | 在 `return acts` 前追加一行 `register_status_actions(game, side, acts)`（含说明注释） | 复用公共 helper，与 `armed_offer`(33018)、`pending_autobahn`(32806) 同款；把状态卡发送权**追加**进白名单，不改排他结构 |

安全性：`register_status_actions` 内部 `status_actions_frozen` 在战斗/经济战/响应待决时冻结、`status_instant_covers` 只放行本窗口那张卡（15247），不会放宽到任意状态卡；发送权 ≠ 执行权，权威校验仍在 `activate_status` 入口。

未动客户端 `play.js`（点击走通用 `activate_status`，白名单补齐即可）；未 bump 版本串（无客户端静态改动）。

## 4. 真实测试矩阵（`tools/_real_test_B11_17729_status_window.js`，8 项全过）

- A. 主场景：status_instant 武装 15247、ready=true、**view.actions 含 `activate_status:15247#1`**（核心断言，bug 存在时红）、awaitingPlay.played=true。
- B. 真实走 `activate_status`：相邻放苏军后发动 15247 → status_used / 日志 / pending_battle 任一命中。
- C. 对照：直接打出建设陆军仍登记 `activate_status:15247#1`（旧行为未误伤）。
- D. 闸门：无硬挂起时 `finish_italy_chain` 仍在白名单（未误加冻结）。

## 5. 回归清单

- `node --check rules.js`：通过。
- `tools/check_reuse.js`：OK，无问题（A 21 原子存在；B/C 未检出绕过/重复）。
- `tools/test_event_cards.js`：205/0 全绿。
- `tools/test_basic_cards.js`：288/9，与基线一致。
- `tools/_run_smoke_report.js`：脚本总数 114，未登记失败**无**，结论 ✅ 全绿（已知白名单 22 个）。
- `_smoke_17729.js` / `_smoke_17729_air.js`：ALL PASS。
- `_smoke_status.js`（20/2）、`_smoke_delegate.js`（8 FAIL）：经 HEAD 版 `rules.js` 对照，同为预存失败，与本改动无关。

## 6. 边界

- 只在卡佩里尼链 `awaitingPlay` 阶段追加状态卡发送权；其它排他分支（pending_battle/response 等）行为不变。
- 15247 发动后若挂起战斗，`italy_chain_can_finish` 会因 `pending_battle` 关闭「结束本步」；按"先结算战斗再结束本步"推进，与租借法案同款口径。
- 服务器需硬重启加载新 `rules.js` 才在前端生效（watch 不可靠）。
