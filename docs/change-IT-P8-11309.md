# 改动文档：IT-P8 意大利前奏 11309 西班牙政变（2026-12-26）

## 1. 玩家口径

`11309 西班牙政变`：`[紧张度+1] 获得1分。检视前奏牌堆，选择并打出其中的[空军军团]或[西班牙志愿军]。`

从意大利自己的前奏牌堆按白名单选出 `11304 空军军团` 或 `11307 西班牙志愿军` 并**完整打出（seg1+seg2）**。

用户裁定走方案 B（检索置顶 + 打顶），不动 `to:'play'`：现有 5 处 `to:'play'` 只 seg1 无问题；`11307` 有 seg2（`when not_played 苏联18008 → 苏联损耗3张`），须完整结算。

## 2. 架构落点（纯 DSL，`prelude/cards.js` 末尾）

依赖批次 1（`9c11b59`）新增的 `search_deck` `cards` 白名单与 `to:'top'`：

```js
'11309': {
	name: '西班牙政变',
	seg1: {
		cost: [{ op: 'tension', delta: 1 }],
		effect: [
			{ op: 'score', n: 1 },
			{ op: 'search_deck', deck: 'prelude', cards: ['11304', '11307'], to: 'top' },
			{ op: 'play_prelude_top' },
		],
	},
},
```

链路：`search_deck` 选中 11304/11307 置顶 → `searchPick` 末尾 `drainEffects` 接 `play_prelude_top` → `nestPlayTop`（`hasSeg2: !!def.seg2`）完整结算两段并记 `P.played['意大利']`。

## 3. 真实测试（`tools/_test_it_11309.js`，19 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：结构与进牌堆、tension+1、得 1 分、候选仅 11304/11307、选 11307 完整结算 seg1+seg2（苏联先 -1 再因 18008 未打出 -3）、选 11304 单段 settled、牌堆无目标卡不挂起不卡死。

## 4. 已知边界（待用户决定是否补修）

牌堆无 11304/11307 时：`search_deck` 记「没有符合条件的牌，跳过」，但紧随的 `play_prelude_top` 仍会打出牌堆顶的无关牌（卡面语义本应「不选就不打」）。现有测试第 4 组仅断言不挂起/不卡死，未固化该行为。若需贴合卡面，可给 `play_prelude_top` 加 `cards` 白名单过滤（与 `search_deck` 同构，纯增量），或在 `to:'top'` 无候选时中止本段后续效果——属独立引擎改动，另批安排。

## 5. 回归

- `node --check prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；批次 1 `_test_play_top_seg2.js` 及既有 blocker 卡不退化。
