# 改动文档：IT-P4 意大利前奏 11306 美国优先（2026-12-25）

## 1. 玩家口径

`11306 美国优先`：`[紧张度-1] [除非美国弃置1张手牌] 获得3分。`

用户裁定采用**方案 B（两段分离，零引擎改动）**，而非方案 A（修 `runSegment` 防重复 `payCost`）。

## 2. 架构落点

`type='PRELUDE'`，纯 DSL 录入 `prelude/cards.js` 的 `EFFECTS` 表末尾，无引擎 / 客户端 / `rules.js` 改动。
照抄 `18409 天羽声明` 的两段结构，把 `tension -1` 与 blocker 物理分离：

```js
'11306': {
	name: '美国优先',
	seg1: { cost: [{ op: 'tension', delta: -1 }] },
	seg2: {
		blocker: {
			targets: ['美国'],
			cost: { op: 'discard_hand', n: 1 },
			label: '除非美国弃置 1 张手牌',
		},
		effect: [{ op: 'score', n: 3 }],
	},
},
```

## 3. 为什么不写单段（引擎陷阱与规避）

`prelude/engine.js` 中 blocker 挂起恢复时，`enemyAnswer`（`:1599`）重入 `runSegment(..., {blockerDone:true})`，
而 `runSegment` 开头（`:2171`）无条件 `payCost`。单段同时含 `cost:[{tension,-1}]` + `blocker` 会导致
`tension -1` 被扣两次（紧张度 ≥1 时必错）。既有 5 张 blocker 卡（14903/18006/18401/18407/18409）
blocker 段均无 cost，故从未暴露。

方案 B 把 `tension -1` 放 `seg1`、blocker 放 `seg2`：`seg2` 无 cost，重入 `runSegment` 时 `payCost` 为空操作，
`tension -1` 全程只扣一次。代价是比卡面单段多两步交互（`prelude_end_seg1` + 第二段「执行/跳过」询问），
与 `18409` 既有交互一致。

## 4. 真实测试（`tools/_test_it_11306.js`，19 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：结构与进牌堆、**防重复扣（置 tension=3，全程恒为 2）**、
`seg1_done` → choice → ask_enemy(美国)、美国不弃牌得 3 分、美国弃牌阻止不得分、美国无手牌直接结算、跳过第二段不得分。

## 5. 回归

- `node --check prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）；`_test_jp_18409.js`（既有 blocker 卡）不退化。
