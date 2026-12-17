# B9 · 英国 15352 布莱切利园拦截代价误弃美国手牌导致卡死

## 1 玩家口径（原话）

> 美国回合游骑兵 + 一日 + 英国布莱切利，会弃美国牌导致卡死。
> 指英国打出布莱切利作为打出代价应该弃 1 英国手牌，实际弃了 1 美国手牌，导致卡死。

## 2 现状 / 探针证据（含代码行）

三层拦截链：美国 17511 游骑兵（`after_deploy_air` 触发）→ 意大利 16700 一日之狮拦（`via:'trigger'`）→ 英国 15352 布莱切利园反拦（`via:'play'`，第 2 层合法上限）。

只读探针 `tools/_probe_B9_ranger_lion_bletchley.js`（真实 `R.action` 驱动）坐实，停在英国拦截窗那一刻（S3）：

- `view.armed_offer = { nation:'英国', cards:['15352'], via:'play' }` —— 窗口归属/代价支付方正确；
- 但 `view.my_nation = '美国'`（当前行动国仍是美国，`rules.js:29977-30017` 的 my_nation 判据未因 armed 窗切到英国）；
- 服务端已把英国手牌牌面下发给 Allies 席位：`view.hands['英国'].cards` 有完整牌面（同阵营互见）。

**根因**：`play.js:5360`（旧）的 `update_echo_discard_box` 用 `view.hands[view.my_nation].cards` 列弃牌候选 → 列出**美国**手牌。玩家点一张美国牌作 `drop`，而服务端 `action_use_armed_offer`（`rules.js:35975-36004`）用 `game.hands[owner='英国']` 过滤 → 美国牌 id 不在英国手牌 → 报「需先选择弃置 1 张手牌」→ 窗口关不掉、卡死。服务端归属校验本身正确，错在客户端候选来源。

对照验证：直接给服务端传英国牌 drop → 链正常收尾；传美国牌 drop → 被拒（`_real_test_B9_bletchley_discard.js` S2/S3）。

## 3 修法（表格）

服务端**不改**（归属口径本就正确）。只改客户端 `play.js` 两处，均在 armed 代价路径：

| 位置 | 改法 | 为什么 |
|---|---|---|
| `play.js:3128`（`update_armed_offer_box` 设置 `pending_echo_discard`） | 追加 `payerNation: ao.nation \|\| null` 字段 | 代价归属国快照来自服务端下发的窗口归属，同源；避免重绘时窗口已关取不到 |
| `play.js:5360`（`update_echo_discard_box` 取候选手牌） | `const _payer = (pd.armed && pd.payerNation) \|\| view.my_nation`，候选改取 `view.hands[_payer].cards` | armed 拦截代价按窗口持有国取牌；非 armed（ECHO/状态卡自身代价）仍走 `my_nation`，行为不变 |

- 无硬编码国名：来源一律取 `view.armed_offer.nation`（服务端算好下发，客户端照抄），符合客户端/服务端同源契约。
- 唯一性保证：`enemy_echo_played` 只有 15352（英/allies）、16700（意/axis）两张，分属不同阵营，不会混进同一窗口，故窗口顶层 `nation` 即唯一代价支付方。
- 配套：`play.html` 的 `?v=` 统一 bump 到 `20261217a`（7 处）。

## 4 真实测试矩阵（`tools/_real_test_B9_bletchley_discard.js`，18/18 ALL PASS）

| 项 | 内容 | 结果 |
|---|---|---|
| S1 | 三层链搭起；复现前置 `my_nation=美国`；服务端已下发英国手牌牌面 | ✓ |
| S2 | 服务端 drop=英国牌 → 代价牌进英国弃牌堆、16700 被反制、美国手牌未误弃、无残留挂起、游骑兵续跑 need:piece | ✓ |
| S3 | 服务端对照：drop=美国牌 → 被拒（证明根因在客户端选牌来源） | ✓ |
| C0/C1a | 真客户端 DOM：拦截按钮存在、点击打开弃牌框 | ✓ |
| C1b/C1c ★★ | 候选卡数=英国手牌数；候选全部来自英国手牌、无美国手牌独有卡 | ✓ |
| C2a/C2b ★★ | 点英国牌确认 → 派发 `use_armed_offer{drop:[英国牌]}` → 服务端接受、代价牌进英国弃牌堆 | ✓ |

## 5 回归清单

- `node --check play.js`：OK；`node tools/check_reuse.js`：OK（无绕过原子/重复原子）。
- `_smoke_armed_trigger_intercept.js` 29/29、`_real_test_paradigm_two_interceptors.js` 24/24、`_real_test_B70_land_sea.js` 30/30、`_real_test_B70_firer_whitelist.js` 18/18。
- `test_basic_cards.js`：288 通过 / 9 失败（与基线一致）。
- 全量冒烟 `_run_smoke_report.js`：114 脚本、22 白名单跳过、**未登记失败：无，✅ 全绿**。
- `_dom_test_15311_armed.js`（1 FAIL）、`_dom_test_pending_echo_modal.js`（4 FAIL）：经 `git stash` 撤销本次改动对比，失败数完全一致，属**预存失败**（jsdom 点击时序 / 旧测试直读模块内 `let` 变量），与本改动无关。

## 6 边界（何时仍会卡 / 何时不生效）

- 本修复只覆盖 **armed 拦截代价框**（`pending_echo_discard.armed=true`）。ECHO/EVENT 卡自身代价、状态卡代价、保护卡代价仍走各自原路径（其代价支付方==当前行动国，无此问题）。
- 若将来新增第三张 `enemy_echo_played` 拦截卡且与现有卡**同阵营**，则一个窗口可能含多国卡，窗口顶层 `nation` 不再唯一——届时需把 `nation` 下放到 `armed_offer.cards[]` 每条并按所选卡取。当前两张卡分属不同阵营，不构成问题。
- 服务端 `action_use_armed_offer` 仍会校验 drop 归属；脚本直接传别国牌仍会被拒（这是正确的防伪造行为）。
- 改 `play.js` 后需重启服务器并按 `rtt-server-ops` 探活；本会话改完需重启才能在线验证。
