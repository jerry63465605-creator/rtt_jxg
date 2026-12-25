# 改动文档：IT-P7 意大利前奏 11305 罗马梦（2026-12-25）

## 1. 玩家口径

`11305 罗马梦`：`<地中海>或相邻地区每有1支意大利部队，获得1分。[紧张度+1] 获得3分。`

用户裁定：**「相邻」= 阵营相邻（走 `get_connections`），不是地理相邻**。计划文件原写「复用/扩展 `score_per_unit`（同 18413/18419/18420 前进基地）」经核查不准确（引擎无该 op，三张前进基地是 ARMAMENT 按「地区被控制」计分），故独立设计。

其余口径：兵种不限（陆/海/空全算）、得分归当前行动国（意大利）、两段式（seg1 无代价按部队计分 / seg2 `[紧张度+1] 获得3分` 可选执行）。

## 2. 架构落点

| 文件 | 改动 |
|---|---|
| `prelude/engine.js` | 新增 `score_per_unit` op（在 `score` 分支附近）：`side:true` 时把 `opt.side = deps.factionOf(who)` 交给 `deps.countPieces`，否则 `opt.spaces=[center]`；`pts = cnt * (eff.n??1)` 走 `deps.atoms.addScore` |
| `rules.js` | deps 注入加 `countPieces: (g,opt) => count_pieces(g,opt)`（`factionOf` 已注入） |
| `prelude/cards.js` | 新增 `'11305'` 两条段 |

```js
'11305': {
	name: '罗马梦',
	seg1: { effect: [{ op: 'score_per_unit', space: '地中海', side: true,
	                   nation: '意大利', n: 1 }] },
	seg2: { cost: [{ op: 'tension', delta: 1 }], effect: [{ op: 'score', n: 3 }] },
},
```

## 3. 复用（禁止手写遍历、连通性只走 get_connections）

| 能力 | 复用对象 |
|---|---|
| 阵营相邻 + 按部队计数 | `count_pieces` → `list_pieces` → `region_spaces` 的 `opt.side` 分支 = `{start} ∪ get_connections(game, start, side)`（`rules.js:174-177`），一跳阵营相邻 + 中心格 |
| 海峡动态控制 | `get_connections` 读 `game.limited_connections[side][s]`（由 `refresh`→`compute_connections` 按海峡控制重算） |
| 得分 | `deps.atoms.addScore` |

`<地中海>` = id 46（海域）。默认 axis 视角邻居 = 西欧(6)/巴尔干(12)/意大利(13)/非洲北部(15)/中东(16)；海峡 15（地中海46↔北海17）、16（阿拉伯海34↔地中海46）默认 `def:'allies'`，故 allies 视角才多出北海(17)/阿拉伯海(34)。

## 4. 真实测试（`tools/_test_it_11305.js`，17 PASS / 0 FAIL）

真实 Episode 2 盘面 + `rules.action` 路径：结构与进牌堆、seg1 按地中海 + 阵营相邻意大利部队数计分、他国/范围外不计、**核心用例：强制海峡 15 为 axis 使北海(17)进入 axis 阵营相邻（地理静态邻接不含 17），在北海放 2 支意大利部队得分 +2，证明走 `get_connections`**、seg2 紧张度+1 得 3 分、跳过 seg2 对照。

## 5. 回归

- `node --check rules.js` / `prelude/engine.js`：OK；`tools/check_reuse.js`：A/B/C 全清。
- `tools/test_basic_cards.js`：288/9（基线一致）。
- 改 `rules.js` 后按 `rtt-server-ops` 重启服务器探活 HTTP=200。
