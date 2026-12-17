# B73 · 17900《八月风暴》让权回归：`newPiece` 丢失 + `played` 永不置位

## 1 玩家口径（原话）

第七节第 6 条原话仅「八月风暴」四字（`docs/todo-2026-11-10.md:99`）。玩家 2026-12-17 追问方向：「应该放宽成可空打更合适吧？可空打从而正确执行，可以避免死锁吗？如果成功发起战斗，从英国让权到苏联再让权到日本飞机替死，会死锁吗，继续排查」。本条先修排查中发现的**两处让权回归**（可空打/空打归属留作下一条）。

## 2 现状 / 探针证据（含代码行）

只读探针（`tools/_probe_17900_katyusha_air.js`、`tools/_probe_17900_chain_deadlock.js`，真实 `R.action`，跑后即删）+ 真实测试 `tools/_real_test_B73_augstorm_delegate.js`（改前 RED：10 FAIL / PASS 4）：

1. **窗口类别**：S1 友方攻击后武装出的是 `kind:'generic'` 窗口（`rules.js:16448` `offer_armed_effects`），非 `kind:'special'`——B61 加 `watch:true` 后 generic 抢先武装，`maybe_arm_su_augstorm` 的 `alreadyArmed` 去重（17045）不再建 special。
2. **newPiece 丢失**：第一步征召苏军后把 `newP` 存进 `armed_offers.find(w=>w.kind==='special').arg.newPiece`（旧 14771），generic 窗口里没有 → 第二步 `gathered`（`Object.assign({},off.arg||{},_sel)`，35939）取不到 → 重跑第一步报「无法在中国东北征召陆军：中国东北 已有本国部队」，陆战永远打不出。
3. **played 缺失**：`refresh_armed_window` 只在 `win.kind==='special'` 时置 `pd.played=true`（旧 16177）→ 17900 走 generic 时 played 恒 false → `action_finish_armed_delegate` 要求 `pd.played`（38354）→ 永远报「当前没有待结束的让权委托」，`current_nation` 永久停苏联。`33274` 的"让权进行中防死锁收口"前提也是 `pd.played===true`，故三级让权（英国→苏联让权→日本飞机代受）虽战斗层 `resolve_battle` 白名单在（33282），归还层仍死锁。
4. 三级链实测（注入 newPiece 隔离）：第二步陆战能挂起 `pending_battle(defend/日本)`、Axis 侧有 `resolve_battle`；但答完后 `pd.played=false` → finish 被拒 → 归还层死锁坐实。

## 3 修法（最小改动）

| # | 位置 | 改法 | 为什么 |
|---|---|---|---|
| 1 | `rules.js` 17900.run 第一步（约 14770） | 把 `newP` 写进 `gathered.newPiece`（handler 35940 已 `off.arg=gathered`），删掉 `find(kind==='special')` 窗口查找 | `gathered` 与 `off.arg` 同源，第二步必能读到；不再依赖不存在的 special 窗口 |
| 2 | `rules.js` `refresh_armed_window`（约 16167） | `played=true` 判据从 `win.kind==='special'` 改为「窗口含 `pending_armed_delegate.card_id` 那张卡」（`_isDelegateWin`），保留 special 分支 | generic/special 都能置 played；按 card_id 匹配不限窗口类别，避免误伤其它 armed 卡 |

未改：卡面/类别（type:'STATUS' 是另一处待定项，未纳入本条）、冷却/代价/候选逻辑、窗口 kind、响应栈。

## 4 真实测试矩阵（`tools/_real_test_B73_augstorm_delegate.js`，14 项 ALL PASS）

| 组 | 断言 | 结果 |
|---|---|---|
| A | A0 窗口+让权存在；A1 newPiece 落进当前窗口 arg（改前 undefined）；征召苏军在东北；need:space 待选 | 4/4 |
| B | B1 不再报"已有本国部队"；B2 卡离手；B3 陆战日志 | 3/3 |
| C | C1 played=true；C2 finish 不再报"没有委托"；C3 归还英国；C4 委托清空 | 4/4 |
| D | D1 不再 find kind===special 存 newPiece；D2 played 判据不再仅 special | 2/2 |

改前该测试 10 FAIL（命中两处回归），改后全绿——是会因 bug 存在而失败的有效测试。

## 5 回归清单

- `_real_test_supp_su.js` 26/26、`_real_test_B61_augstorm_friendly_self.js` 16/16、`_real_test_17900_manual_finish.js` 33/33、`_real_test_17721_skill_defer.js` 23/23 全绿。
- `test_basic_cards.js`：288 通过 / 9 失败（与基线一致）。
- 全量冒烟 `_run_smoke_report.js`：114 脚本，未登记失败：无，✅ 全绿。
- `node --check rules.js` OK；`tools/check_reuse.js` OK。
- 按 `rtt-server-ops` 重启服务器 + 探活 HTTP=200。

### 测试脚本过期断言同步（非产品代码）

`tools/_real_test_supp_su.js` 有 2 条断言写死 `kind==='special'` 窗口（B61 watch:true 后窗口已是 generic）：⑥ 找 pending、⑨ 要求窗口保留。改前 5 FAIL、改后 2 FAIL；这 2 条为过期断言，已改为「找含 17900 的窗口（不限 kind）」与「卡离手+进弃牌堆+played=true 即成立」，更新后 26/26 全绿。改动只在该测试脚本，不改产品代码。

## 6 边界（何时仍会卡 / 何时不生效）

- **周边无敌占陆地**：本条未改；现状仍是征召后 skip（白嫖一支苏军、代价未付、委托残留 played=false）。已登记为下一条（放宽可空打 + 前置判定移到征召之前）。
- **卡类别 `type:'STATUS'`**：`card_effect_of('17900')` 返回 null（实现在 `ECHO_EFFECTS`，分派按 type）。armed 路径直接查 `ECHO_EFFECTS` 不受影响，但通用分派路径取不到效果；作为独立待定项，未纳入本条。
- 本改动仅覆盖 17900 的让权窗口；其它 special 委托卡（17535 等）的 `played` 判据保持原样（special 分支保留）。
