# 改动文档：IT-A2 意大利军备 11312 布雷舰（2026-12-26）

## 1. 玩家口径

`11312 布雷舰`：`敌方国家在<地中海>建设海军后：消灭该海军。`

用户确认：卡面「建设海军后」按 `on:'build'` + `type==='navy'`（不含征召 `recruit`），与 `18318 越南独立同盟会` 的 `['build','recruit']` 不同。

## 2. 架构落点（`rules.js`）

照抄 `18318 越南独立同盟会`（`rules.js:18563` / `:19574`），仅换时点 `on:'build'`、兵种 navy、地区地中海、行动国意大利：

```js
RESPONSE_EFFECTS['11312'] = {
	name: '布雷舰', actor: '意大利',
	trigger: {
		on: 'build',
		filter: (g, ctx, side) => {
			if (side !== AXIS || !ctx) return false
			if (ctx.type !== 'navy') return false
			const sea = space_id_of('地中海')
			if (sea == null || ctx.space == null) return false
			if (Number(ctx.space) !== Number(sea)) return false
			return faction_of_nation(ctx.nation) !== AXIS
		},
	},
	notes: '敌方国家在<地中海>建设海军后：消灭该海军',
}
```

`RESPONSE_EFFECT_IMPL['11312']` 取 `ctx.piece_id`，`eliminate_piece(game,'意大利',地中海,pid,{type:'navy'})`，返回 `{ok, desc}`。双表齐备后 `isCardImplemented` 为真，自动进意大利前奏牌堆。

## 3. 复用（禁止手写遍历）

| 能力 | 复用对象 |
|---|---|
| 建设后派发 | `request_responses('build', {nation,space,type,piece_id})`（`rules.js:10579`） |
| 消灭海军 | `eliminate_piece` → `eliminate_candidates`（只排空军，`type:'navy'` 精确匹配） |
| 标签 | `piece_candidate_label` |
| 阵营 | `faction_of_nation`（意大利属 axis，敌方为 allies） |

## 4. 真实测试（`tools/_test_it_11312.js`，16 PASS / 0 FAIL）

真实 Episode 2 盘面 + `_internal` 原子：注册双表与进牌堆、filter 门禁（build/navy/地中海/敌方/axis/无 ctx）、经真实 `build_piece` 造英国地中海海军后由 impl 消灭、目标已不在场如实报原因。

## 5. 回归

- `node --check rules.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）。
- 改 `rules.js` 后需重启服务器探活 HTTP=200。
