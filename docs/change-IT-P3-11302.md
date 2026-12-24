# 改动文档：IT-P3 意大利前奏 11302 反共产国际协定（2026-12-25）

## 1. 玩家口径

`11302 反共产国际协定`：`[紧张度+1] 苏联损耗4张前奏牌，意大利获得1分。`

卡面只有 `[紧张度+1]` 一个代价标记，单段 `seg1`；「苏联损耗4张前奏牌」与「意大利获得1分」是同一段内的两个效果（无第二段方括号代价）。

## 2. 架构落点

`type='PRELUDE'`，纯 DSL 录入 `prelude/cards.js` 的 `EFFECTS` 表末尾，无引擎 / 客户端 / `rules.js` 改动。
与 `18408 天津事变` seg1（`tension+1` + `attrition_prelude`）同构，只是把「+1 分」作为收益放进同一段 `effect` 数组：

```js
'11302': {
	name: '反共产国际协定',
	seg1: {
		cost: [{ op: 'tension', delta: 1 }],
		effect: [
			{ op: 'attrition_prelude', n: 4, targets: ['苏联'] },
			{ op: 'score', n: 1 },
		],
	},
},
```

## 3. 复用（禁止手写遍历）

| 能力 | 复用对象 |
|---|---|
| 紧张度 / 前奏牌损耗 / 得分 | `prelude/engine.js` 现成 op：`tension` / `attrition_prelude` / `score` |
| 同段多效果 | `engine.js:2196` `frame.restEffects = (seg.effect||[]).slice()` 逐条 `applyEffect`，原生支持 |
| 指定国损耗 | `attrition_prelude`（`engine.js:1147-1175`）：`targets` 显式数组时只处理该国，牌堆不足按实际张数损耗并记日志 |

`score` 的 `nation` 是当前行动国（意大利），`n:1` 即意大利 +1 分（轴心分 `g.score.axis` +1）。

## 4. 真实测试（`tools/_test_it_11302.js`，15 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：EFFECTS 结构与进牌堆、单段直接 settled、紧张度+1、苏联前奏牌堆 -4 / 弃牌堆 +4、意大利得分 +1、日志如实记录；以及苏联牌堆不足 4 张时按实际张数损耗且不报错、得分照常。

## 5. 回归

- `node --check prelude/cards.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）。
