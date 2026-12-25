# 改动文档：IT-A4 意大利军备 11316 伊拉克独立运动（2026-12-26）

## 1. 玩家口径

`11316 伊拉克独立运动`：`计分阶段开始时，若<中东>没有敌方国家陆军：英国损耗4张牌。`

意大利最后一张卡（意大利 18/18 全部完成）。照抄 `14916 佩内明德`（`rules.js:18948`/`:20186`）的条件 + `attrition_passive` 模式，条件改「`<中东>` 无敌方陆军」、损耗 4 张、不加分。

## 2. 架构落点（`rules.js`）

```js
RESPONSE_EFFECTS['11316'] = {
	name: '伊拉克独立运动', actor: '意大利',
	trigger: {
		on: 'scoring',
		filter: (g, ctx, side) => {
			if (!ctx || ctx.nation !== '意大利' || side !== AXIS) return false
			return !has_pieces(g, { space: '中东', enemyOf: '意大利', types: ['army'] })
		},
	},
	notes: '计分阶段开始时，若<中东>没有敌方国家陆军：英国损耗4张牌',
}
```

`RESPONSE_EFFECT_IMPL['11316']`：`attrition_passive(game,'英国',4)`，返回 `{ok:true, desc:'英国损耗 N 张牌'}`（不加分）。双表齐备后自动进意大利前奏牌堆。

## 3. 复用（禁止手写遍历）

| 能力 | 复用对象 |
|---|---|
| 敌方陆军判定 | `has_pieces(g,{space:'中东',enemyOf:'意大利',types:['army']})`（`list_pieces` 的 `enemyOf` = 阵营 ≠ 本国阵营） |
| 英国损耗 | `attrition_passive(game,'英国',4)`（牌库不足按既有口径扣同盟分） |
| 地区 | `data.id_of('中东')` = 16（land） |
| 阵营 | 意大利属 axis，敌方 = 同盟国 |

## 4. 真实测试（`tools/_test_it_11316.js`，17 PASS / 0 FAIL）

真实 Episode 2 盘面 + `_internal` 原子：注册双表与进牌堆、filter 门禁（scoring/意大利/axis/中东无敌方陆军、有敌方陆军不触发、仅轴心/己方陆军或敌方海军仍触发）、impl 英国正式牌库 -4/弃牌堆 +4 且不加分、牌库不足按 `attrition_passive` 扣同盟分。

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）。
- 改 `rules.js` 后需重启服务器探活 HTTP=200。
