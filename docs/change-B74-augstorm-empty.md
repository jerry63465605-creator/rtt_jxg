# B74 · 17900《八月风暴》续集：周边无敌军放宽可空打 + 修 skip 白嫖征召

## 1 玩家口径（原话）

第七节第 6 条原话仅「八月风暴」四字（`docs/todo-2026-11-10.md:99`）。玩家 2026-12-17 追问：「应该放宽成可空打更合适吧？可空打从而正确执行，可以避免死锁吗？」。本次拍板两处口径：
- **空打范围 = 空地 + 敌占**：相邻陆地中「无棋子的空地」或「有敌方阵营棋子（含仅敌空军）」均可作陆战目标，排除纯友方占领格。
- **卡类别 `type:'STATUS'` 单开后续条**：本条不碰，另开待办。

B73 已修让权回归（newPiece 同源 + played 置位），本条是 B73 文档 §6 预留的「下一条」。

## 2 现状 / 探针证据（含代码行）

只读探针（`tools/_probe_B74_conn.js`，跑后即删）+ 改前 RED 测试（`tools/_real_test_B74_augstorm_empty.js`，改前 8 FAIL / 8 PASS）：

1. **白嫖征召**：`17900.run` 第一步先 `recruit_piece`（旧 `rules.js:14750`）落地苏军，再算候选；周边只有空地 / 仅敌空军时 `cands=[]`，`14768` 返回 skip。但 handler 在 skip 分支不付代价（`rules.js:36025`），`played` 不置位 → 白嫖一支苏军 + 代价未付 + 委托残留。改前测试 C1 实测 `before=0 after=1`。
2. **候选过窄**：旧候选判据 `pieces_on(i).some(p => faction !== 苏联)` 只认敌占格；纯空地不进候选，改前测试 A1/A2/A5/A6/A7 全 FAIL（第一步直接 skip、无陆战日志、卡未离手）。
3. **引擎已支持空打**：`do_battle(target_piece=null)`（`rules.js:24762-24823`）走空打分支，含苏联中立可打日本的中立检查（`24784-24798`）；17900 第二步 `14740` 本就传 `null`。卡面「以此陆军发起1次陆战」未限定敌占区，放宽不与卡面冲突。
4. **地形事实**：中国东北(21) 相邻 19/20/22/24 均陆地、40 东海为海域，存在可空打空地场景；连通性经 `get_connections(g,NE,'allies')` 取，5 格双向相邻。

## 3 修法（最小改动，仅 `rules.js` 17900.run 第一步一处）

| # | 位置 | 改法 | 为什么 |
|---|---|---|---|
| 1 | `rules.js` 17900.run 第一步（约 14749） | 把候选计算**移到 `recruit_piece` 之前**；`cands` 为空直接 return skip，不发生征召 | 无候选时不落地苏军，修白嫖 / 代价未付 / 委托残留 |
| 2 | 同上 | 候选判据改为 `pieces_on(i).length === 0 \|\| pieces_on(i).some(p => faction !== 苏联)`，纳入空地与敌占（含仅敌空军），排除纯友军格；连通性仍走 `get_connections` | 与引擎空打口径同源；不手写遍历、不直读 `.connections` |
| 3 | 第二步 `do_battle(...,null,'land')` | **不动** | 引擎已支持空打，无需改 |

未改：卡面 / 类别、代价、让权窗口、响应栈、其它卡。改后 `node --check rules.js` OK。

## 4 真实测试矩阵（`tools/_real_test_B74_augstorm_empty.js`，16 项 ALL PASS）

| 组 | 断言 | 改前 | 改后 |
|---|---|---|---|
| A | A0 窗口+让权；A1 进入 need:space；A2 候选含空地 19/22；A3 排除纯友军格 20/24；A4 苏军在 NE；A5 空打后卡离手；A6 陆战日志；A7 last_battle target=19 | 5 FAIL | 8/8 ✓ |
| B | B1 候选含仅敌空军格 22；B2 仅敌空军格空打后卡离手 | 2 PASS | 2/2 ✓ |
| C | C1 无候选不白嫖征召（改前 before=0 after=1）；C2 卡仍在手 | 1 FAIL | 2/2 ✓ |
| D | D1 候选判定在征召之前；D2 判据含空地；D3 仍只取陆地格 | 2 FAIL | 3/3 ✓ |

改前 8 FAIL（命中两处缺陷），改后 16/16——是会因 bug 存在而失败的有效测试。

## 5 回归清单

- `_real_test_B73_augstorm_delegate.js` 14/14、`_real_test_supp_su.js` 26/26、`_real_test_17900_manual_finish.js` 33/33、`_real_test_17721_skill_defer.js` 23/23、`_real_test_B61_augstorm_friendly_self.js` 16/16 全绿。
- `test_basic_cards.js`：288 通过 / 9 失败（与基线一致，无新增）。
- 全量冒烟 `_run_smoke_report.js`：114 脚本，未登记失败：无，✅ 全绿（22 个已知白名单）。
- `node --check rules.js` OK；`tools/check_reuse.js` OK。
- 按 `rtt-server-ops` 重启服务器 + 探活 HTTP=200。

## 6 边界（何时仍会卡 / 何时不生效）

- **纯友方占领格**：按玩家口径排除（不进候选）——相邻全是友军占领时无候选，卡 skip、不征召、不白嫖，符合预期。
- **中立国限制**：苏联中立时 `do_battle` 空打仍过中立检查——enemies 含德/意但缺日本（不覆盖整个敌对阵营），故对日本方向空打放行，与 `docs/change-neutral-su-japan.md` 口径一致；对已覆盖全体敌国的中立国（如美国）空打仍拒。
- **卡类别 `type:'STATUS'`**：本条未改；已在 B75（2026-12-17）把 `cards.js` 的 type 改为 `EFFECT`，`card_effect_of('17900')` 现返回 `ECHO_EFFECTS['17900']`。
- 本条只覆盖 17900 第一步候选与征召顺序；B73 的让权归还（played/finish）保持不变。
