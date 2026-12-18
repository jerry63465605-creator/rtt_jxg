# 改动文档：B78 卡佩里尼拦截链后鱼雷选区回传旧卡 id（2026-12-19）

## 1. 玩家口径 / 症状

> G7e 鱼雷(15212) 被英国《布莱切利园》(15352) 拦截，再被意大利《一日之狮》(16700) 反拦截后，
> 恢复的鱼雷窗口无法选地区继续；点高亮地区后服务端提示「手中没有这张牌」。

## 2. 现状 / 探针证据

| 环节 | 状态 | 证据 |
|---|---|---|
| 鱼雷武装 | ✅ | 拦截链结束后 `view.armed_offer.cards` 恢复为 `15212#1` |
| 白名单发送权 | ✅ | `view.actions` 含 `use_armed_offer` |
| 客户端点地区 | ❌ | 回传的是被反拦截卡 `16700`，不是窗口里显示的 `15212#1` |

根因：客户端 `armed_resolving_card` 是模块级全局，整条拦截链里被最后一次反拦截卡（16700）覆盖；
拦截链把鱼雷窗口恢复后，这个全局变量没有跟着窗口回退。点地区时用它当 `card` 发出
`use_armed_offer`，服务端按 `16700` 找手牌 → 「手中没有这张牌」，鱼雷永远打不出去。
服务端引擎全流程本身正确（真实盘面用正确卡 id 跑 `use_armed_offer` 成功）。

## 3. 修法（表格）

| # | 位置 | 改法 | 为什么 |
|---|---|---|---|
| 1 | `play.js` `update_armed_offer_box` 的 `ao.pending` 分支 | 取 `_windowCards = (ao.cards||[]).map(c=>c.card)`；若 `armed_resolving_card` 不在 `_windowCards` 中，重置为 `_windowCards[0]` | 判定同源：以当前窗口的 `armed_offer.cards` 为权威，杜绝全局残留跨窗口污染 |

配套：`play.html` 版本串 `20261219a → 20261219b`（7 处）。

## 4. 真实测试（`tools/_dom_test_B78_intercept_armed2.js`）

- 全程不刷新模拟拦截链：点高亮地区回传 `{"a":"use_armed_offer","arg":{"card":"15212#1","space":8}}`。
- 换回 HEAD 版 `play.js` → 1 FAIL（`★★ 全程不刷新后，点地区回传鱼雷(15212)`），证明测试因 bug 而红。
- 另 `tools/_dom_test_B78_intercept_armed.js` 3/3 PASS 覆盖基础拦截。

## 5. 回归

- `node --check play.js` / `rules.js`、`tools/check_reuse.js`：OK。
- `tools/_real_test_B11_17729_status_window.js` 8/8；`_smoke_17729.js` / `_smoke_17729_air.js` ALL PASS。
- 静态 JS 改动，服务无需重启，浏览器强刷即可（版本串已 bump）。

## 6. 边界

- 只在窗口非空且当前卡不在窗口内时纠正；窗口里的多张卡仍由玩家原选择决定，不强改其选择。
- 不碰服务端拦截引擎，只修客户端全局变量与窗口不同步。
