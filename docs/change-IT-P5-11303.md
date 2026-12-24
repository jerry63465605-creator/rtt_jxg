# 改动文档：IT-P5 意大利前奏 11303 十二群岛基地（2026-12-25）

## 1. 玩家口径

`11303 十二群岛基地`：`[紧张度+1] 在<地中海>征召1支海军。[若英国弃置1张手牌] 失去3分。`

卡面写「若」（字面：若英国弃 1 张手牌 → 意大利失 3 分），与引擎现成 `blocker`（「除非对手弃牌，否则本段效果生效」，弃牌 = 阻止）方向相反。

**用户裁定采用等效变换，维持引擎不动**：不新增反向 `ask_enemy` 分支，而是把「失 3 分」提前到第一段无条件执行，第二段用标准 blocker「除非英国弃 1 张手牌，否则 +3」抵消。

## 2. 等效性（“若 P 则 Q” ≡ “先执行 Q，再『除非 P 否则撤销 Q』”）

| 英国选择 | seg1 | seg2（除非英国弃 1 手牌，否则 +3） | 意大利净分 | 字面「若」语义 |
|---|---|---|---|---|
| 弃 1 张手牌 | −3 | 被阻止，+3 不生效 | −3 | 若英国弃牌 → 失 3 分 ✅ |
| 不弃牌 | −3 | +3 生效 | 0 | 若英国不弃 → 不失分 ✅ |
| 无手牌可弃 | −3 | 无人付得起 → 直接 +3 | 0 | 英国没弃牌 → 不失分 ✅ |

## 3. 架构落点

`type='PRELUDE'`，纯 DSL 录入 `prelude/cards.js` 的 `EFFECTS` 表末尾，无引擎 / 客户端 / `rules.js` 改动：

```js
'11303': {
	name: '十二群岛基地',
	seg1: {
		cost: [{ op: 'tension', delta: 1 }],
		effect: [
			{ op: 'recruit', space: '地中海', type: 'navy', n: 1 },
			{ op: 'score', n: -3 },
		],
	},
	seg2: {
		blocker: {
			targets: ['英国'],
			cost: { op: 'discard_hand', n: 1 },
			label: '除非英国弃置 1 张手牌',
		},
		effect: [{ op: 'score', n: 3 }],
	},
},
```

`<地中海>` 为单格海域（`data.js:927`，`terrain:'sea'`），征召 `navy` 匹配；`recruit` 不预筛，交 `recruit_piece` 报原因。

## 4. 真实测试（`tools/_test_it_11303.js`，19 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：结构与进牌堆、seg1 即时效果（tension+1、地中海征召海军、先失 3 分）、`seg1_done`→choice→ask_enemy(英国)、以及上表三种分支净分等效、跳过第二段保留 −3 对照。

## 5. 回归

- `node --check prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；既有 blocker 卡 `18409` 不退化。
