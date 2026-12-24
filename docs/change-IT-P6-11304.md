# 改动文档：IT-P6 意大利前奏 11304 空军军团（2026-12-25）

## 1. 玩家口径

`11304 空军军团`：`[紧张度+1] 所有敌方国家损耗2张前奏牌。德国可打出前奏手牌中的[秃鹰军团]。`

用户特别核查「帮德国打出 14906 是否涉及让权德国操作」→ **不涉及**：
`to:'play'` 由意大利玩家代选德国手牌中的 14906，引擎以德国名义自动结算 14906.seg1，全程不切换 `P.current_nation`、不设 `game.delegate`、不改 `game.active`（`engine.js:1761-1790`、`handle:2525`）。且意/德同属 Axis，本就是同一玩家。

## 2. 架构落点

`type='PRELUDE'`，纯 DSL 录入 `prelude/cards.js` 的 `EFFECTS` 表末尾，无引擎 / 客户端 / `rules.js` 改动。
与 `11307/18008 西班牙志愿军` 同构，两点差异：`attrition_prelude` 无 `targets`（= 所有敌方）、无 seg2（卡面无「若之前或此次未打出」惩罚段）：

```js
'11304': {
	name: '空军军团',
	seg1: {
		cost: [{ op: 'tension', delta: 1 }],
		effect: [
			{ op: 'attrition_prelude', n: 2 },
			{ op: 'search_deck', deck: 'hand', fromNation: '德国',
				card: '14906', to: 'play' },
		],
	},
},
```

## 3. 复用（禁止手写遍历）

| 能力 | 复用对象 |
|---|---|
| 所有敌方损耗 | `attrition_prelude` 无 `targets` 时缺省 = 所有敌国（`engine.js:1156-1158`，同 `14906` 的 `{op:'attrition_prelude',n:1}`） |
| 帮对方打出手牌 | `search_deck deck:'hand' fromNation:'德国' card:'14906' to:'play'`（同 `11307`/`18008`） |
| 嵌套打出防卡死 | `to:'play'` 只结算 seg1、`hasSeg2:false`（`engine.js:1778-1787`） |

前奏仅六国（`ORDER_OF_NATIONS = 德国/英国/日本/苏联/意大利/美国`），意大利属轴心，敌方 = 英国/苏联/美国（法/中无前奏牌堆）。

## 4. 真实测试（`tools/_test_it_11304.js`，29 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：结构与进牌堆、扫德国手牌挂起且 `current_nation` 恒为意大利（不让权）、
帮德国打出 14906 后 `P.played[德国]` 记账且嵌套结算其 seg1（所有敌方各再损耗 1 张 + 从德国牌堆顶打出 1 张军备卡）、
敌方三国各 -3、轴心不损耗、德国无 14906 时跳过仅损耗 2 张。

## 5. 回归

- `node --check prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；`_test_18008_11307.js` 不退化。
