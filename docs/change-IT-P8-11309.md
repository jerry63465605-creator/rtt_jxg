# 改动文档：IT-P8 意大利前奏 11309 西班牙政变（2026-12-26）

## 1. 玩家口径

`11309 西班牙政变`：`[紧张度+1] 获得1分。检视前奏牌堆，选择并打出其中的[空军军团]或[西班牙志愿军]。`

从意大利自己的前奏牌堆按白名单选出 `11304 空军军团` 或 `11307 西班牙志愿军` 并**完整打出（seg1+seg2）**。

用户裁定走方案 B（检索置顶 + 打顶），不动 `to:'play'`：现有 5 处 `to:'play'` 只 seg1 无问题；`11307` 有 seg2（`when not_played 苏联18008 → 苏联损耗3张`），须完整结算。

## 2. 架构落点

依赖批次 1（`9c11b59`）新增的 `search_deck` `cards` 白名单与 `to:'top'`；纯 DSL 录入 `prelude/cards.js` 末尾：

```js
'11309': {
	name: '西班牙政变',
	seg1: {
		cost: [{ op: 'tension', delta: 1 }],
		effect: [
			{ op: 'score', n: 1 },
			{ op: 'search_deck', deck: 'prelude', cards: ['11304', '11307'], to: 'top' },
			{ op: 'play_prelude_top', cards: ['11304', '11307'] },
		],
	},
},
```

链路：`search_deck` 选中 11304/11307 置顶 → `searchPick` 末尾 `drainEffects` 接 `play_prelude_top` → `nestPlayTop`（`hasSeg2: !!def.seg2`）完整结算两段并记 `P.played['意大利']`。

## 3. 真实测试（`tools/_test_it_11309.js`，21 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：结构与进牌堆、tension+1、得 1 分、候选仅 11304/11307、选 11307 完整结算 seg1+seg2（苏联先 -1 再因 18008 未打出 -3）、选 11304 单段 settled、牌堆无目标卡不挂起不误打无关顶牌。

## 4. 边界修复（用户裁定选 1）

牌堆无 11304/11307 时原本 `search_deck` 跳过但 `play_prelude_top` 仍会误打无关顶牌。已给 `play_prelude_top` 增加 `cards` 白名单过滤（`prelude/engine.js`，与 `type` 过滤并存、与 `search_deck` 的 `cards` 同构，纯增量）：顶面 id 不在白名单即「跳过」，不掘牌堆。11309 的 `play_prelude_top` 同步加 `cards:['11304','11307']`。测试第 4 组断言未误打 15200 且日志记录跳过。

## 5. 回归

- `node --check prelude/engine.js` / `prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；`_test_play_top_seg2.js` 17/0、`_test_18008_11307.js` 及既有 `_test_it_*` 不退化。
- 改 `prelude/engine.js` 后需重启服务器生效。
