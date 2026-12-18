# 改动文档：B77 卡佩里尼免费打出潜艇行动后 鱼雷/潜艇基地「可打却点不了」（2026-12-19）

## 1. 玩家口径（原话）

> 德国因卡佩里尼打出电动潜艇目标英国式，鱼雷显示了可打出，但不能打出，客户端弹出的窗口冲突了？意大利潜艇基地同理？

## 2. 现状 / 探针证据（含代码行）

实时页面 CDP（`game 17`，Axis 视角）+ 只读探针实证：

```
ask_state.kind = "italy_chain"
ask_box 文本 = "卡佩里尼：德国 处置《电动潜艇》 已打出，点「结束本步」继续下一位。 结束本步（下一位）"
view.armed_offer.cards = [G7e 鱼雷(15212#3), 波尔多潜艇基地(17705#75)]
view.actions 含 use_armed_offer / skip_armed_offer
服务端直接 use_armed_offer：鱼雷 -> pending.need='space'；潜艇基地 -> 英国追加损耗 3（均正常）
```

| 环节 | 状态 | 证据 |
|---|---|---|
| armed_offer 武装 | ✅ | 两张卡都在 `view.armed_offer.cards` |
| 白名单发送权 | ✅ | `view.actions` 含 `use_armed_offer` |
| 服务端执行 | ✅ | 真实 game17 状态跑 `use_armed_offer` 两卡都成功 |
| **客户端弹框** | ❌ | `#ask_box` 被 italy_chain「结束本步」占用；`update_armed_offer_box:2968` 见别的框占用就让位 |

根因一句话：`#ask_box` 单槽位，渲染顺序 armed_offer(play.js:1175) 早于 italy_chain(1183)；`update_armed_offer_box` 让位(p2968)，而 italy_chain 在 `awaitingPlay.played + canFinish` 时无条件 `claim_ask_box('italy_chain')`(p1921)，把「打出鱼雷/潜艇基地」按钮挤掉。属客户端弹框争抢（rtt-client-server-contract 六节），与服务端无关。

## 3. 修法（表格）

| # | 位置 | 改法 | 为什么 |
|---|---|---|---|
| 1 | `play.js:1921` 前（italy_chain `awaitingPlay` 分支） | 若 `view.armed_offer.cards` 非空（本方可见，判定同源），不 claim、不画「结束本步」，直接 return；所占用 ask_box 是 italy_chain 时先清掉 | 让 armed_offer 框显示「打出/不打出」；处理完武装窗口后下一帧本框自然恢复，不破坏链推进 |

配套：`play.html` 版本串 `20261217a → 20261219a`（7 处）统一 bump，避免强刷仍用旧 JS。

## 4. 真实测试矩阵（`tools/_dom_test_B77_italy_chain_armed.js`，6 项全过）

用真实 game17 存档 + jsdom 真客户端渲染：
- A ★★ ask_box 显示「打出《G7e 鱼雷》」「打出《波尔多潜艇基地》」，不再显示「结束本步」。
- B ★★ ask_box 文本由 armed_offer 占用（含打出提示）。
- C ★★ 点鱼雷「打出」→ 派发 `use_armed_offer{card:'15212#3'}`。
- D armed_offer 消失后「结束本步」框恢复（让位可逆）。
- 对比：换回 HEAD 版 play.js，前 4 项 FAIL（5 FAIL/1 PASS）——测试会因 bug 存在而红。

## 5. 回归清单

- `node --check play.js` / `rules.js`：通过。
- `tools/check_reuse.js`：OK。
- `tools/_real_test_B11_17729_status_window.js`：8/8。
- `_smoke_17729.js` / `_smoke_17729_air.js`：ALL PASS。
- `tools/_run_smoke_report.js`：114 脚本，未登记失败无，✅ 全绿。

## 6. 边界

- 只让位给本方可见的 armed_offer（服务端按阵营下发，客户端不自行判归属）；其它 italy_chain 状态（未打出/无 canFinish）不受影响。
- 服务重启 + 强刷后生效（静态 JS + 版本串 bump）。
